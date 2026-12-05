import { NextResponse, type NextRequest } from "next/server";
import { getDictionary, LOCALES } from "@/i18n";
import { hasCronSecret } from "@/lib/cron-auth";
import { serverEnv } from "@/lib/env";
import { callBot, webhookSecret } from "@/lib/telegram/bot";
import { miniAppUrl } from "@/lib/telegram/links";

export const dynamic = "force-dynamic";

/**
 * One-time bot setup after deploying (and after changing the domain):
 *
 *   curl -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/telegram/setup
 *
 * Points the webhook at this deployment (with a secret token), sets the
 * commands and descriptions in every language and turns the bot's menu
 * button into "open the Mini App". Idempotent.
 */
export async function GET(request: NextRequest) {
  if (!hasCronSecret(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const telegram = serverEnv.telegram();
  if (!telegram) {
    return NextResponse.json({ error: "Set TELEGRAM_BOT_TOKEN and TELEGRAM_BOT_USERNAME first" }, { status: 400 });
  }
  const site = serverEnv.siteUrl();
  if (!site.startsWith("https://")) {
    return NextResponse.json({ error: "Telegram needs an https NEXT_PUBLIC_SITE_URL" }, { status: 400 });
  }

  try {
    await callBot("setWebhook", {
      url: `${site}/api/telegram/webhook`,
      secret_token: webhookSecret(telegram.botToken),
      allowed_updates: ["message", "my_chat_member"],
    });

    for (const locale of [undefined, ...LOCALES]) {
      const bot = getDictionary(locale ?? "ru").telegram.bot;
      const language = locale ? { language_code: locale } : {}; // none = every other language
      await callBot("setMyCommands", {
        commands: [
          { command: "start", description: bot.commandStart },
          { command: "help", description: bot.commandHelp },
          { command: "stop", description: bot.commandStop },
        ],
        ...language,
      });
      await callBot("setMyDescription", { description: bot.description, ...language });
      await callBot("setMyShortDescription", { short_description: bot.shortDescription, ...language });
    }

    await callBot("setChatMenuButton", {
      menu_button: { type: "web_app", text: "🎅 Санта", web_app: { url: miniAppUrl(site) } },
    });

    const info = await callBot<{ url: string; pending_update_count: number; last_error_message?: string }>(
      "getWebhookInfo",
    );
    return NextResponse.json({
      ok: true,
      bot: `@${telegram.username}`,
      webhook: info.url,
      pending: info.pending_update_count,
      lastError: info.last_error_message ?? null,
      miniApp: miniAppUrl(site),
    });
  } catch (e) {
    // Bot API error descriptions never contain the token
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 502 });
  }
}
