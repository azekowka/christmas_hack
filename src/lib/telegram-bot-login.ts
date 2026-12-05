import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { auth, getPool } from "@/lib/auth/server";
import { serverEnv } from "@/lib/env";

/**
 * Sign-in through the Telegram bot, no phone number typed anywhere:
 *   start  → row with a public `code` (goes into t.me/<bot>?start=<code>) and a private
 *            `secret` that only the browser holds;
 *   webhook→ the user presses Start, Telegram tells us who they are → row is confirmed;
 *   claim  → the browser presents the secret; we sign the confirmed identity exactly like
 *            the Login Widget would, so Better Auth's Telegram plugin finds / links /
 *            creates the user (one account per Telegram id, whichever way they came).
 */

const TTL_MINUTES = 5;
const MAX_PER_IP = 10; // new logins per IP per 10 minutes
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

export type TelegramFrom = { id: number; first_name?: string; username?: string; language_code?: string };
type Identity = { telegramId: string; firstName: string | null; username: string | null };

export async function startBotLogin(ip: string): Promise<{ secret: string; code: string } | null> {
  const pool = getPool();
  await pool.query(`delete from better_auth.telegram_login where expires_at < now() - interval '1 day'`);
  const { rows } = await pool.query(
    `select count(*)::int as n from better_auth.telegram_login where ip = $1 and created_at > now() - interval '10 minutes'`,
    [ip],
  );
  if (rows[0].n >= MAX_PER_IP) return null;

  const secret = randomBytes(32).toString("base64url");
  const code = randomBytes(16).toString("base64url");
  await pool.query(
    `insert into better_auth.telegram_login (code, secret_hash, ip, expires_at)
     values ($1, $2, $3, now() + make_interval(mins => $4))`,
    [code, sha256(secret), ip, TTL_MINUTES],
  );
  return { secret, code };
}

/** Called by the webhook when somebody presses Start with a code. First press wins. */
export async function confirmBotLogin(code: string, from: TelegramFrom): Promise<boolean> {
  const res = await getPool().query(
    `update better_auth.telegram_login
        set telegram_id = $2, first_name = $3, username = $4, confirmed_at = now()
      where code = $1 and confirmed_at is null and expires_at > now()`,
    [code, String(from.id), from.first_name ?? null, from.username ?? null],
  );
  return res.rowCount === 1;
}

/** Atomically takes a confirmed login (single use). */
export async function claimBotLogin(secret: string): Promise<"pending" | "expired" | Identity> {
  const pool = getPool();
  const hash = sha256(secret);
  const claimed = await pool.query(
    `update better_auth.telegram_login set consumed_at = now()
      where secret_hash = $1 and confirmed_at is not null and consumed_at is null and expires_at > now()
      returning telegram_id, first_name, username`,
    [hash],
  );
  if (claimed.rowCount === 1) {
    const r = claimed.rows[0];
    return { telegramId: r.telegram_id, firstName: r.first_name, username: r.username };
  }
  const { rows } = await pool.query(
    `select (consumed_at is null and expires_at > now()) as open from better_auth.telegram_login where secret_hash = $1`,
    [hash],
  );
  return rows[0]?.open ? "pending" : "expired";
}

/** Widget-style payload signed with the bot token, as the Telegram plugin verifies it. */
export function signedWidgetData(identity: Identity, botToken: string, now = Date.now()): Record<string, string | number> {
  const data: Record<string, string | number> = {
    id: Number(identity.telegramId),
    first_name: identity.firstName || identity.username || "Telegram",
    auth_date: Math.floor(now / 1000),
    ...(identity.username ? { username: identity.username } : {}),
  };
  const check = Object.keys(data)
    .sort()
    .map((k) => `${k}=${data[k]}`)
    .join("\n");
  const secret = createHash("sha256").update(botToken).digest();
  return { ...data, hash: createHmac("sha256", secret).update(check).digest("hex") };
}

type TelegramApi = { signInWithTelegram: (o: { body: Record<string, string | number>; headers?: Headers; asResponse: true }) => Promise<Response> };

/** Signs the identity in through Better Auth; the Response carries the session cookies. */
export async function signInConfirmed(identity: Identity, headers: Headers): Promise<Response> {
  const botToken = serverEnv.telegramBotToken();
  if (!botToken) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  return (auth.api as unknown as TelegramApi).signInWithTelegram({
    body: signedWidgetData(identity, botToken),
    headers,
    asResponse: true,
  });
}

export function webhookSecretMatches(received: string | null): boolean {
  const expected = serverEnv.telegramWebhookSecret();
  if (!expected || !received) return false;
  return timingSafeEqual(createHash("sha256").update(expected).digest(), createHash("sha256").update(received).digest());
}

const MESSAGES = {
  ru: { ok: "Готово! Вернитесь на сайт — вход выполнится автоматически.", expired: "Ссылка устарела. Вернитесь на сайт и нажмите «Войти через бота» ещё раз.", hello: "Это бот Тайного Санты. Чтобы войти, нажмите «Войти через бота» на сайте." },
  kk: { ok: "Дайын! Сайтқа оралыңыз — кіру автоматты түрде орындалады.", expired: "Сілтеме ескірді. Сайтқа оралып, «Бот арқылы кіру» түймесін қайта басыңыз.", hello: "Бұл Құпия Санта боты. Кіру үшін сайттағы «Бот арқылы кіру» түймесін басыңыз." },
  en: { ok: "Done! Go back to the website — you will be signed in automatically.", expired: "This link has expired. Go back to the website and press “Sign in via Telegram bot” again.", hello: "This is the Secret Santa bot. To sign in, press “Sign in via Telegram bot” on the website." },
} as const;

export const botMessage = (lang: string | undefined, key: "ok" | "expired" | "hello") =>
  MESSAGES[lang?.startsWith("kk") ? "kk" : lang?.startsWith("en") ? "en" : "ru"][key];

export async function sendBotMessage(chatId: number, text: string): Promise<void> {
  const token = serverEnv.telegramBotToken();
  if (!token) return;
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: AbortSignal.timeout(8_000),
    });
  } catch (error) {
    console.error("[telegram-bot] sendMessage failed:", error);
  }
}
