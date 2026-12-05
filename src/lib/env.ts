/**
 * Environment access. Secrets (service key, SMTP password, cron secret) are
 * read only on the server and never shipped to the browser — only
 * NEXT_PUBLIC_* values are inlined into client bundles.
 */

function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}. Copy .env.example to .env.local and fill it in.`,
    );
  }
  return value;
}

export const publicEnv = {
  supabaseUrl: () =>
    required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabaseKey: () =>
    required(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    ),
  telegramBotUsername: () => process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME ?? "",
};

export const serverEnv = {
  betterAuthSecret: () => required("BETTER_AUTH_SECRET", process.env.BETTER_AUTH_SECRET),
  betterAuthApiKey: () => process.env.BETTER_AUTH_API_KEY,
  databaseUrl: () => required("DATABASE_URL", process.env.DATABASE_URL),
  /** Legacy JWT secret of the Supabase project: signs the tokens RLS sees as auth.uid(). */
  supabaseJwtSecret: () => required("SUPABASE_JWT_SECRET", process.env.SUPABASE_JWT_SECRET),
  google: () =>
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET }
      : null,
  telegramBotToken: () => process.env.TELEGRAM_BOT_TOKEN,
  telegramGateway: () => ({
    token: process.env.TELEGRAM_GATEWAY_TOKEN,
    /** "console" prints codes to the server log instead of sending them (development). */
    mode: process.env.TELEGRAM_GATEWAY_MODE === "live" ? ("live" as const) : ("console" as const),
  }),
  /** Phone sign-in needs a real delivery channel; the "console" mode only prints codes to the log. */
  phoneSignIn: () => {
    const { token, mode } = serverEnv.telegramGateway();
    return mode === "live" && Boolean(token);
  },
  /** Secret Telegram sends back in X-Telegram-Bot-Api-Secret-Token on every webhook call. */
  telegramWebhookSecret: () => process.env.TELEGRAM_WEBHOOK_SECRET,
  supabaseSecretKey: () =>
    required(
      "SUPABASE_SECRET_KEY",
      process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY,
    ),
  siteUrl: () =>
    (
      process.env.NEXT_PUBLIC_SITE_URL ??
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : "http://localhost:3000")
    ).replace(/\/$/, ""),
  cronSecret: () => process.env.CRON_SECRET,
  smtp: () => {
    const host = process.env.SMTP_HOST;
    if (!host) return null;
    return {
      host,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: (process.env.SMTP_SECURE ?? "").toLowerCase() === "true",
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
      from: process.env.SMTP_FROM ?? "Тайный Санта <no-reply@example.com>",
    };
  },
};
