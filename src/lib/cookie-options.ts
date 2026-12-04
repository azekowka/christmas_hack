/**
 * Cookies inside Telegram.
 *
 * On phones and in Telegram Desktop the Mini App is a top-level web view,
 * but Telegram Web shows it in an iframe on web.telegram.org — a cross-site
 * context where browsers neither send nor store SameSite=Lax cookies. Once
 * the app has been opened from Telegram (marker cookie below), the session
 * and language cookies are written as SameSite=None; Secure; Partitioned
 * (CHIPS): they work in that iframe and stay confined to it.
 */
export const TELEGRAM_COOKIE = "tg";

export const telegramCookieOptions = { sameSite: "none", secure: true, partitioned: true } as const;

/** Extra options for Supabase auth cookies; undefined keeps the library defaults (SameSite=Lax). */
export function authCookieOptions(inTelegram: boolean) {
  return inTelegram ? telegramCookieOptions : undefined;
}

/** Options for the language cookie (one year). */
export function localeCookieOptions(inTelegram: boolean) {
  return {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    ...(inTelegram
      ? telegramCookieOptions
      : { sameSite: "lax" as const, secure: process.env.NODE_ENV === "production" }),
  };
}
