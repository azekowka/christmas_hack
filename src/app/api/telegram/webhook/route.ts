import { NextResponse, type NextRequest } from "next/server";
import { botMessage, confirmBotLogin, sendBotMessage, webhookSecretMatches, type TelegramFrom } from "@/lib/telegram-bot-login";

type Update = {
  message?: { text?: string; chat?: { id: number; type: string }; from?: TelegramFrom & { is_bot?: boolean } };
};

const START = /^\/start(?:@\w+)?(?:\s+([A-Za-z0-9_-]{16,64}))?$/;

/** Telegram → us. Register with setWebhook + secret_token (see .env.example). */
export async function POST(request: NextRequest) {
  if (!webhookSecretMatches(request.headers.get("x-telegram-bot-api-secret-token"))) {
    return new NextResponse(null, { status: 401 });
  }
  const update = (await request.json().catch(() => null)) as Update | null;
  const message = update?.message;
  const match = START.exec(message?.text?.trim() ?? "");
  if (match && message?.chat?.type === "private" && message.from && !message.from.is_bot) {
    const lang = message.from.language_code;
    if (match[1]) {
      const ok = await confirmBotLogin(match[1], message.from);
      await sendBotMessage(message.chat.id, botMessage(lang, ok ? "ok" : "expired"));
    } else {
      await sendBotMessage(message.chat.id, botMessage(lang, "hello"));
    }
  }
  return NextResponse.json({ ok: true });
}
