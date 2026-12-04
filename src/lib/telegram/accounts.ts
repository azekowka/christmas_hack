import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { User } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { TelegramUser } from "./init-data";
import { localeFromTelegram, nameFromTelegram } from "./links";

/**
 * Telegram identities. Everything here runs with the service key and must
 * only be called once the Telegram user has been verified — by initData
 * (Mini App), by the webhook secret (bot updates) or by a one-time token.
 */

/**
 * Supabase Auth needs an e-mail, so accounts created in Telegram get a
 * placeholder on the reserved .invalid TLD (RFC 2606). Nothing is ever sent
 * there and it is never shown.
 */
const PLACEHOLDER_DOMAIN = "telegram.invalid";

export const isTelegramPlaceholderEmail = (email: string | null | undefined) =>
  !!email && email.toLowerCase().endsWith(`@${PLACEHOLDER_DOMAIN}`);

/** Signed up through Telegram: there is no e-mail or password to fall back to. */
export const isTelegramOnly = (user: Pick<User, "app_metadata">) => user.app_metadata?.telegram_only === true;

export type TelegramAccount = {
  user_id: string;
  telegram_chat_id: number | null;
  username: string | null;
  notifications: boolean;
};

const usernameOf = (u: Pick<TelegramUser, "username">) =>
  u.username && /^[A-Za-z0-9_]{1,32}$/.test(u.username) ? u.username : null;

/** In a private chat the chat id equals the user id; usable once the user let the bot write. */
const chatIdOf = (u: TelegramUser) => (u.allows_write_to_pm ? u.id : null);

export async function findTelegramAccount(telegramUserId: number): Promise<TelegramAccount | null> {
  const { data } = await createAdminClient()
    .from("telegram_accounts")
    .select("user_id, telegram_chat_id, username, notifications")
    .eq("telegram_user_id", telegramUserId)
    .maybeSingle();
  return data;
}

/** Keeps the username and the chat id current after a verified launch or bot message. */
export async function touchTelegramAccount(
  account: TelegramAccount,
  u: Pick<TelegramUser, "username">,
  chatId: number | null,
) {
  const patch: { username?: string | null; telegram_chat_id?: number } = {};
  const username = usernameOf(u);
  if (username !== account.username) patch.username = username;
  if (chatId && chatId !== account.telegram_chat_id) patch.telegram_chat_id = chatId;
  if (Object.keys(patch).length === 0) return;
  await createAdminClient().from("telegram_accounts").update(patch).eq("user_id", account.user_id);
}

/** The bot may (not) write to this Telegram user any more. */
export async function setTelegramChat(telegramUserId: number, chatId: number | null) {
  await createAdminClient()
    .from("telegram_accounts")
    .update({ telegram_chat_id: chatId })
    .eq("telegram_user_id", telegramUserId);
}

/**
 * Links a verified Telegram user to an existing app account (replacing a
 * Telegram account linked before). "taken": that Telegram account already
 * belongs to someone else.
 */
export async function linkTelegram(
  userId: string,
  u: TelegramUser,
  chatId: number | null = chatIdOf(u),
): Promise<"linked" | "taken"> {
  const existing = await findTelegramAccount(u.id);
  if (existing && existing.user_id !== userId) return "taken";
  if (existing) {
    await touchTelegramAccount(existing, u, chatId);
    return "linked";
  }
  const { error } = await createAdminClient()
    .from("telegram_accounts")
    .upsert(
      {
        user_id: userId,
        telegram_user_id: u.id,
        telegram_chat_id: chatId,
        username: usernameOf(u),
        notifications: true,
        linked_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
  if (error?.code === "23505") return "taken";
  if (error) throw new Error(error.message);
  return "linked";
}

/** Creates an account for a verified Telegram user who has none. Returns its id. */
export async function createTelegramUser(u: TelegramUser): Promise<string> {
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email: `tg${u.id}@${PLACEHOLDER_DOMAIN}`,
    email_confirm: true,
    // app_metadata can only be set with the service key — users cannot fake it
    app_metadata: { telegram_only: true },
    user_metadata: { display_name: nameFromTelegram(u), locale: localeFromTelegram(u.language_code) },
  });
  if (error || !data.user) throw new Error(`createUser: ${error?.code ?? error?.message ?? "no user"}`);

  const id = data.user.id;
  const { error: linkError } = await admin.from("telegram_accounts").insert({
    user_id: id,
    telegram_user_id: u.id,
    telegram_chat_id: chatIdOf(u),
    username: usernameOf(u),
  });
  if (linkError) {
    await admin.auth.admin.deleteUser(id);
    throw new Error(`link: ${linkError.code ?? linkError.message}`);
  }
  // the placeholder address must never be mailed
  await admin.from("profiles").update({ email_notifications: false }).eq("id", id);
  return id;
}

/**
 * Starts a session for a user the server has just verified through
 * Telegram: a one-time magic-link token is minted with the service key and
 * redeemed at once into this response's cookies. No e-mail is sent.
 */
export async function signInAs(userId: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data: found } = await admin.auth.admin.getUserById(userId);
  const email = found.user?.email;
  if (!email) return false;

  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  const tokenHash = data?.properties?.hashed_token;
  if (error || !tokenHash) {
    console.error("[telegram] generateLink failed", error?.message);
    return false;
  }
  const supabase = await createClient({ telegram: true });
  const { error: verifyError } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
  if (verifyError) {
    console.error("[telegram] verifyOtp failed", verifyError.message);
    return false;
  }
  return true;
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** One-time token for t.me/<bot>?start=link_<token>; valid for 15 minutes. Only its hash is stored. */
export async function createLinkToken(userId: string): Promise<string> {
  const admin = createAdminClient();
  const token = randomBytes(24).toString("base64url");
  await admin.from("telegram_link_tokens").delete().eq("user_id", userId);
  await admin.from("telegram_link_tokens").delete().lt("expires_at", new Date().toISOString());
  const { error } = await admin.from("telegram_link_tokens").insert({ token_hash: hashToken(token), user_id: userId });
  if (error) throw new Error(error.message);
  return token;
}

/** Redeems a link token (once). Returns the account it was issued for, or null if unknown or expired. */
export async function consumeLinkToken(token: string): Promise<string | null> {
  const { data } = await createAdminClient()
    .from("telegram_link_tokens")
    .delete()
    .eq("token_hash", hashToken(token))
    .gt("expires_at", new Date().toISOString())
    .select("user_id")
    .maybeSingle();
  return data?.user_id ?? null;
}
