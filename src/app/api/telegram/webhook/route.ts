import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { fmt, getDictionary, LOCALES, type Locale } from "@/i18n";
import { serverEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendMessage, webhookSecret, withAppButton } from "@/lib/telegram/bot";
import { forgetChat, rememberChat, setChatNotifications } from "@/lib/telegram/chats";
import { localeFromTelegram, startParamToPath } from "@/lib/telegram/links";

export const dynamic = "force-dynamic";

type From = { id: number; is_bot?: boolean; first_name: string; language_code?: string };
type Chat = { id: number; type: string };
type Update = {
  message?: { chat: Chat; from?: From; text?: string };
  my_chat_member?: { chat: Chat; from: From; new_chat_member: { status: string } };
};

function fromTelegram(request: NextRequest) {
  const telegram = serverEnv.telegram();
  if (!telegram) return false;
  const given = Buffer.from(request.headers.get("x-telegram-bot-api-secret-token") ?? "");
  const expected = Buffer.from(webhookSecret(telegram.botToken));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Bot updates. Only Telegram knows the secret token set with setWebhook, so a
 * request without it is refused. Private chats only:
 *  - /start [payload] remembers the chat and answers with a button that opens
 *    the Mini App; join_CODE opens an invitation, g_<id> a group,
 *  - /stop turns notifications off, /start turns them back on,
 *  - blocking / unblocking the bot forgets / remembers the chat.
 */
export async function POST(request: NextRequest) {
  if (!fromTelegram(request)) return NextResponse.json({ ok: false }, { status: 401 });
  try {
    await handle((await request.json()) as Update);
  } catch (e) {
    console.error("[telegram] update failed", (e as Error).message);
  }
  // always 200: otherwise Telegram redelivers the same update again and again
  return NextResponse.json({ ok: true });
}

async function handle(update: Update) {
  const member = update.my_chat_member;
  if (member?.chat.type === "private") {
    const status = member.new_chat_member.status;
    if (status === "kicked") await forgetChat(member.from.id);
    if (status === "member") await rememberChat(member.from.id, member.chat.id);
    return;
  }

  const message = update.message;
  const from = message?.from;
  if (!message || !from || from.is_bot || message.chat.type !== "private" || !message.text) return;
  const chatId = message.chat.id;
  const [rawCommand = "", ...rest] = message.text.trim().split(/\s+/);
  const command = rawCommand.toLowerCase().replace(/@\w+$/, "");
  const { t, name } = await whoIs(from);

  if (command === "/start") {
    await rememberChat(from.id, chatId);
    return start(chatId, t, name, rest.join(" "));
  }
  if (command === "/stop") {
    await setChatNotifications(from.id, false);
    return sendMessage(chatId, { text: t.telegram.bot.stopped });
  }
  return sendMessage(chatId, withAppButton(t.telegram.bot.help, t.telegram.open));
}

/** Language to answer in and the user's name, if this Telegram is tied to an account. */
async function whoIs(from: From) {
  const { data } = await createAdminClient().rpc("telegram_user", { p_telegram_id: String(from.id) }).maybeSingle();
  const locale = data && LOCALES.includes(data.locale as Locale) ? (data.locale as Locale) : localeFromTelegram(from.language_code);
  return { t: getDictionary(locale), name: data?.display_name ?? null };
}

async function start(chatId: number, t: ReturnType<typeof getDictionary>, name: string | null, payload: string) {
  const path = startParamToPath(payload);

  if (path?.startsWith("/join/")) {
    const code = path.slice("/join/".length).replaceAll("O", "0");
    const { data: group } = await createAdminClient().from("groups").select("name, status").eq("invite_code", code).maybeSingle();
    if (!group) return sendMessage(chatId, withAppButton(t.telegram.bot.inviteNotFound, t.telegram.open));
    if (group.status !== "open") {
      return sendMessage(chatId, withAppButton(fmt(t.telegram.bot.inviteClosed, { group: group.name }), t.telegram.open));
    }
    return sendMessage(chatId, withAppButton(fmt(t.telegram.bot.invite, { group: group.name }), t.telegram.open, path));
  }
  if (name && !path) return sendMessage(chatId, withAppButton(fmt(t.telegram.bot.welcomeBack, { name }), t.telegram.open));
  return sendMessage(chatId, withAppButton(t.telegram.bot.welcome, t.telegram.open, path ?? undefined));
}
