import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/** The part of Telegram's WebAppUser the app uses. */
const userSchema = z.object({
  id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  first_name: z.string().max(256),
  last_name: z.string().max(256).optional(),
  username: z.string().max(64).optional(),
  language_code: z.string().max(35).optional(),
  allows_write_to_pm: z.boolean().optional(),
  is_bot: z.boolean().optional(),
});

export type TelegramUser = z.infer<typeof userSchema>;

export type InitData = {
  user: TelegramUser;
  authDate: Date;
  /** `startapp` parameter of a direct Mini App link, if any. */
  startParam: string | null;
};

/** Launch data older than this is refused, so a leaked string cannot be replayed for long. */
export const INIT_DATA_MAX_AGE_SECONDS = 24 * 60 * 60;

/**
 * Validates Mini App launch data (`Telegram.WebApp.initData`) as Telegram
 * documents it: all received fields except `hash`, sorted by key and joined
 * as `key=value` lines, must be signed with HMAC-SHA256 under the key
 * HMAC-SHA256("WebAppData", bot token). The browser cannot forge this
 * without the bot token, which lives only on the server.
 *
 * Returns the parsed data, or null when the signature, the age or the user
 * is not valid. Never trust `initDataUnsafe` from the client instead.
 */
export function verifyInitData(
  raw: string,
  botToken: string,
  { maxAgeSeconds = INIT_DATA_MAX_AGE_SECONDS, now = Date.now() }: { maxAgeSeconds?: number; now?: number } = {},
): InitData | null {
  if (typeof raw !== "string" || !raw || raw.length > 10_000 || !botToken) return null;

  const params = new URLSearchParams(raw);
  const hash = params.get("hash");
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) return null;

  const fields = new Map<string, string>();
  for (const [key, value] of params) {
    if (key === "hash") continue;
    if (fields.has(key)) return null; // a repeated key makes the string ambiguous
    fields.set(key, value);
  }
  const dataCheckString = [...fields.keys()]
    .sort()
    .map((key) => `${key}=${fields.get(key)}`)
    .join("\n");

  const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
  const expected = createHmac("sha256", secret).update(dataCheckString).digest();
  const given = Buffer.from(hash, "hex");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  const authDate = Number(fields.get("auth_date"));
  if (!Number.isSafeInteger(authDate) || authDate <= 0) return null;
  const age = now / 1000 - authDate;
  if (age > maxAgeSeconds || age < -300) return null;

  let user: unknown;
  try {
    user = JSON.parse(fields.get("user") ?? "");
  } catch {
    return null;
  }
  const parsed = userSchema.safeParse(user);
  if (!parsed.success || parsed.data.is_bot) return null;

  return { user: parsed.data, authDate: new Date(authDate * 1000), startParam: fields.get("start_param") ?? null };
}
