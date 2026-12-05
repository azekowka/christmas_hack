import "server-only";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { phoneNumber } from "better-auth/plugins";
import { dash, sentinel } from "@better-auth/infra";
import { telegram } from "better-auth-telegram";
import { Pool } from "pg";
import { LOCALES, type Locale } from "@/i18n";
import { sendAuthEmail } from "@/lib/auth/email";
import { isStrongPassword } from "@/lib/auth/errors";
import { publicEnv, serverEnv } from "@/lib/env";
import { isAllowedPhone, phonePlaceholderEmail } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";
import { removeGiftPhotos } from "@/lib/photos";
import { sendTelegramCode } from "@/lib/telegram-gateway";
import { rememberChat } from "@/lib/telegram/chats";

/** One connection pool per server instance (survives hot reloads in development). */
const globalForPool = globalThis as unknown as { __authPool?: Pool };
const getPool = () => (globalForPool.__authPool ??= new Pool({ connectionString: serverEnv.databaseUrl(), max: 5 }));

const AVATAR_BUCKET = "avatars";
const isProd = process.env.NODE_ENV === "production";
const PASSWORD_PATHS = new Set(["/sign-up/email", "/reset-password", "/change-password", "/set-password"]);

/** The (already verified) Mini App user from initData; in a private chat the chat id equals the user id. */
function parseMiniAppUser(initData: string): { id: number; allows_write_to_pm?: boolean } | null {
  try {
    const user = JSON.parse(new URLSearchParams(initData).get("user") ?? "null");
    return Number.isSafeInteger(user?.id) && user.id > 0 ? user : null;
  } catch {
    return null;
  }
}

function localeFromCookie(cookieHeader: string | null | undefined): Locale {
  const value = cookieHeader?.match(/(?:^|;\s*)locale=([a-z]{2})/)?.[1];
  return LOCALES.includes(value as Locale) ? (value as Locale) : "ru";
}

/**
 * Removes everything the database cannot cascade on its own (gift photos,
 * avatars, draw chains) before Better Auth deletes the user row.
 */
async function prepareAccountDeletion(user: { id: string }) {
  const admin = createAdminClient();
  const { data: received } = await admin.from("assignments").select("id").eq("receiver_id", user.id);
  await removeGiftPhotos((received ?? []).map((a) => a.id));
  const { error } = await admin.rpc("prepare_account_deletion", { p_user_id: user.id });
  if (error) throw new Error(`prepare_account_deletion failed: ${error.message}`);
  const { data: files } = await admin.storage.from(AVATAR_BUCKET).list(user.id);
  if (files?.length) await admin.storage.from(AVATAR_BUCKET).remove(files.map((f) => `${user.id}/${f.name}`));
}

function createAuth() {
  const google = serverEnv.google();
  const apiKey = serverEnv.betterAuthApiKey();
  /** Without SMTP nobody can receive confirmation links, so e-mail sign-up cannot require them. */
  const requireEmailVerification = serverEnv.smtp() !== null;

  return betterAuth({
    appName: "Тайный Санта",
    baseURL: process.env.BETTER_AUTH_URL ?? serverEnv.siteUrl(),
    secret: serverEnv.betterAuthSecret(),
    trustedOrigins: [serverEnv.siteUrl()],
    database: getPool(),
    advanced: {
      database: { generateId: "uuid" },
      cookiePrefix: "santa",
      skipTrailingSlashes: true,
      useSecureCookies: isProd,
      // Telegram Web shows the Mini App in an iframe on web.telegram.org: a cross-site context where
      // SameSite=Lax cookies are neither stored nor sent. Partitioned (CHIPS) keeps them in that iframe.
      // Cross-site requests are still refused by Better Auth's origin check (trustedOrigins).
      ...(isProd ? { defaultCookieAttributes: { sameSite: "none" as const, secure: true, partitioned: true } } : {}),
    },
    user: {
      additionalFields: {
        locale: { type: "string", required: false, defaultValue: "ru", input: true },
      },
      changeEmail: {
        enabled: true,
        // phone / Telegram accounts hold an unverified placeholder: let them set a real address
        // (it stays unverified until the link is clicked, so it is not trusted anywhere before that)
        updateEmailWithoutVerification: true,
        sendChangeEmailConfirmation: ({ user, newEmail, url }) =>
          sendAuthEmail("change", { ...user, email: newEmail }, url),
      },
      deleteUser: { enabled: true, beforeDelete: prepareAccountDeletion },
    },
    hooks: {
      after: createAuthMiddleware(async (ctx) => {
        // Mini App opened with "allow messages": the bot may write to this user, no /start needed
        if (ctx.path !== "/telegram/miniapp/signin" || !ctx.context.newSession) return;
        const raw = (ctx.body as { initData?: unknown } | undefined)?.initData;
        const user = typeof raw === "string" ? parseMiniAppUser(raw) : null;
        if (user?.allows_write_to_pm) await rememberChat(user.id, user.id);
      }),
      // Password rule at the trust boundary: applies to every path that sets a password.
      before: createAuthMiddleware(async (ctx) => {
        if (!PASSWORD_PATHS.has(ctx.path)) return;
        const body = (ctx.body ?? {}) as { password?: unknown; newPassword?: unknown };
        const pw = body.newPassword ?? body.password;
        if (typeof pw === "string" && !isStrongPassword(pw)) {
          throw new APIError("BAD_REQUEST", { code: "PASSWORD_TOO_WEAK", message: "PASSWORD_TOO_WEAK" });
        }
      }),
    },
    databaseHooks: {
      user: {
        create: {
          // Social / Telegram sign-ups get the language of the browser they came from
          before: async (user, ctx) => {
            const cookie = ctx?.headers?.get("cookie") ?? ctx?.request?.headers.get("cookie");
            return { data: { ...user, locale: (user as { locale?: string }).locale ?? localeFromCookie(cookie) } };
          },
        },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      // sensitive actions (delete account, add e-mail) are confirmed in the UI, not by session age
      freshAge: 0,
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification,
      minPasswordLength: 8,
      maxPasswordLength: 72,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, url }) =>
        sendAuthEmail("reset", user as unknown as Parameters<typeof sendAuthEmail>[1], url),
    },
    emailVerification: {
      sendOnSignUp: requireEmailVerification,
      autoSignInAfterVerification: true,
      sendVerificationEmail: ({ user, url }) =>
        sendAuthEmail("verify", user as unknown as Parameters<typeof sendAuthEmail>[1], url),
    },
    socialProviders: google ? { google: { ...google, prompt: "select_account" } } : {},
    account: {
      // Only Google (it verifies the e-mail) may attach itself to an existing account automatically.
      accountLinking: { enabled: true, trustedProviders: ["google"] },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 60,
      customRules: {
        "/phone-number/send-otp": { window: 60, max: 3 },
        "/phone-number/verify": { window: 60, max: 10 },
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60, max: 3 },
        "/request-password-reset": { window: 60, max: 3 },
      },
    },
    plugins: [
      phoneNumber({
        otpLength: 6,
        expiresIn: 300,
        allowedAttempts: 5,
        phoneNumberValidator: isAllowedPhone,
        sendOTP: ({ phoneNumber: phone, code }) => sendTelegramCode(phone, code),
        signUpOnVerification: {
          getTempEmail: phonePlaceholderEmail,
          getTempName: () => "Санта",
        },
      }),
      telegram({
        botToken: serverEnv.telegramBotToken(),
        botUsername: publicEnv.telegramBotUsername(),
        maxAuthAge: 60 * 60 * 24,
        // /tg: sign-in from the signed initData Telegram hands the Mini App
        miniApp: { enabled: true },
      }),
      ...(apiKey ? [dash({ apiKey }), sentinel({ apiKey })] : []),
      nextCookies(), // must be last: lets Server Actions set the session cookie
    ],
  });
}

type Auth = ReturnType<typeof createAuth>;
let instance: Auth | undefined;

/**
 * Created on first use, so importing this module (e.g. during `next build`)
 * never needs the secrets. All callers use the same instance.
 */
const real = () => (instance ??= createAuth()) as object;
export const auth: Auth = new Proxy({} as Auth, {
  get: (_, prop) => Reflect.get(real(), prop),
  has: (_, prop) => Reflect.has(real(), prop),
});

export type Session = Auth["$Infer"]["Session"];
