/**
 * Environment access. Secrets (service key, SMTP password, cron secret, bot token) are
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
};

export const serverEnv = {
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
  /** Telegram bot + Mini App. Without a token and a username the Telegram features stay hidden. */
  telegram: () => {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const username = process.env.TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, "");
    if (!botToken || !username) return null;
    // a self-hosted Bot API server (or a local stub in development) instead of api.telegram.org
    const apiUrl = (process.env.TELEGRAM_API_URL || "https://api.telegram.org").replace(/\/$/, "");
    return { botToken, username, apiUrl };
  },
};
