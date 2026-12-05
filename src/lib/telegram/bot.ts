import "server-only";
import { createHmac } from "node:crypto";
import { serverEnv } from "@/lib/env";
import { miniAppUrl } from "./links";

/** Minimal Telegram Bot API client (plain fetch, JSON). */

export class TelegramApiError extends Error {
  constructor(
    readonly code: number,
    description: string,
    readonly retryAfter?: number,
  ) {
    super(description);
    this.name = "TelegramApiError";
  }

  /** The bot may not write to this chat: blocked, deleted account, or never started. */
  get chatUnreachable() {
    return this.code === 403 || (this.code === 400 && /chat not found|user not found/i.test(this.message));
  }
}

type ApiResponse<T> =
  | { ok: true; result: T }
  | { ok: false; error_code: number; description: string; parameters?: { retry_after?: number } };

export async function callBot<T = unknown>(method: string, payload: Record<string, unknown> = {}): Promise<T> {
  const telegram = serverEnv.telegram();
  if (!telegram) throw new Error("Telegram bot is not configured");
  // the token is part of the URL: never log the URL itself
  const res = await fetch(`${telegram.apiUrl}/bot${telegram.botToken}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  const body = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!body) throw new TelegramApiError(res.status, `HTTP ${res.status}`);
  if (!body.ok) throw new TelegramApiError(body.error_code, body.description, body.parameters?.retry_after);
  return body.result;
}

type InlineButton = { text: string; web_app: { url: string } };

/**
 * A message with a button that opens the Mini App at an app route (the Mini
 * App signs the user in first). Telegram accepts web_app buttons only for
 * HTTPS URLs; in local development the link goes into the text instead.
 */
export function withAppButton(text: string, cta: string, path?: string) {
  const url = miniAppUrl(serverEnv.siteUrl(), path);
  if (url.startsWith("https://")) {
    return { text, buttons: [[{ text: cta, web_app: { url } }]] as InlineButton[][] };
  }
  return { text: `${text}\n\n${cta}: ${url}`, buttons: undefined };
}

/** Plain text only: names and group titles come from users and must not be parsed as markup. */
export function sendMessage(chatId: number, { text, buttons }: { text: string; buttons?: InlineButton[][] }) {
  return callBot("sendMessage", {
    chat_id: chatId,
    text: text.slice(0, 4096),
    link_preview_options: { is_disabled: true },
    ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}),
  });
}

/**
 * Value Telegram echoes in `X-Telegram-Bot-Api-Secret-Token` on every
 * webhook call. Derived from the bot token, so there is nothing extra to
 * configure, and only someone holding the token can produce it.
 */
export function webhookSecret(botToken: string) {
  return createHmac("sha256", botToken).update("secret-santa:webhook").digest("hex");
}

/**
 * Delivers one notification. "unreachable" means the bot may not write to
 * the user any more — the caller forgets the chat id.
 */
export async function sendTelegramNotification(
  chatId: number,
  { text, cta, path }: { text: string; cta: string; path: string },
): Promise<"sent" | "unreachable" | "failed"> {
  const message = withAppButton(`🎅 ${text}`, cta, path);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await sendMessage(chatId, message);
      return "sent";
    } catch (e) {
      if (e instanceof TelegramApiError) {
        if (e.chatUnreachable) return "unreachable";
        if (e.code === 429 && attempt === 0 && (e.retryAfter ?? 60) <= 5) {
          await new Promise((resolve) => setTimeout(resolve, (e.retryAfter ?? 1) * 1000));
          continue;
        }
      }
      console.error("[telegram] send failed", (e as Error).message);
      return "failed";
    }
  }
  return "failed";
}
