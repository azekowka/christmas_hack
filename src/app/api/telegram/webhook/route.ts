import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { fmt, getDictionary, LOCALES, type Locale } from "@/i18n";
import { serverEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  consumeLinkToken,
  findTelegramAccount,
  linkTelegram,
  setTelegramChat,
  touchTelegramAccount,
  type TelegramAccount,
} from "@/lib/telegram/accounts";
import { sendMessage, webhookSecret, withAppButton } from "@/lib/telegram/bot";
import { linkTokenFromStartParam, localeFromTelegram, startParamToPath } from "@/lib/telegram/links";

export const dynamic = "force-dynamic";

type From = {
  id: number;
  is_bot?: boolean;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
};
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
 * Bot updates. Only Telegram knows the secret token set with setWebhook, so
 * a request without it is refused. The bot talks in private chats only:
 *  - /start [payload] greets with a button that opens the Mini App; payloads
 *    open an invitation (join_CODE) or link the account (link_TOKEN),
 *  - /stop turns notifications off, /start turns them back on,
 *  - blocking / unblocking the bot clears / restores the delivery chat.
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
    if (status === "kicked") await setTelegramChat(member.from.id, null);
    if (status === "member") await setTelegramChat(member.from.id, member.chat.id);
    return;
  }

  const message = update.message;
  const from = message?.from;
  if (!message || !from || from.is_bot || message.chat.type !== "private" || !message.text) return;
  const chatId = message.chat.id;
  const [rawCommand = "", ...rest] = message.text.trim().split(/\s+/);
  const command = rawCommand.toLowerCase().replace(/@\w+$/, "");
  const payload = rest.join(" ");

  if (command === "/start") {
    const token = linkTokenFromStartParam(payload);
    return token ? connect(chatId, from, token) : start(chatId, from, payload);
  }

  const { account, t } = await context(from);
  if (command === "/stop") {
    if (!account) return sendMessage(chatId, withAppButton(t.telegram.bot.notLinked, t.telegram.open));
    await createAdminClient().from("telegram_accounts").update({ notifications: false }).eq("user_id", account.user_id);
    return sendMessage(chatId, { text: t.telegram.bot.stopped });
  }
  return sendMessage(chatId, withAppButton(t.telegram.bot.help, t.telegram.open));
}

/** The linked account (if any) and the language to answer in. */
async function context(from: From): Promise<{ account: TelegramAccount | null; t: ReturnType<typeof getDictionary>; name: string | null }> {
  const account = await findTelegramAccount(from.id);
  let locale = localeFromTelegram(from.language_code);
  let name: string | null = null;
  if (account) {
    const { data } = await createAdminClient()
      .from("profiles")
      .select("display_name, locale")
      .eq("id", account.user_id)
      .single();
    if (data) {
      name = data.display_name;
      if (LOCALES.includes(data.locale as Locale)) locale = data.locale as Locale;
    }
  }
  return { account, t: getDictionary(locale), name };
}

async function start(chatId: number, from: From, payload: string) {
  const { account, t, name } = await context(from);
  const path = startParamToPath(payload);

  if (account) {
    await touchTelegramAccount(account, from, chatId);
    if (!payload) {
      // a plain /start turns notifications back on after /stop
      await createAdminClient().from("telegram_accounts").update({ notifications: true }).eq("user_id", account.user_id);
      return sendMessage(chatId, withAppButton(fmt(t.telegram.bot.welcomeBack, { name }), t.telegram.open));
    }
  }

  if (path?.startsWith("/join/")) {
    const code = path.slice("/join/".length).replaceAll("O", "0");
    const { data: group } = await createAdminClient()
      .from("groups")
      .select("name, status")
      .eq("invite_code", code)
      .maybeSingle();
    if (!group) return sendMessage(chatId, withAppButton(t.telegram.bot.inviteNotFound, t.telegram.open));
    if (group.status !== "open") {
      return sendMessage(chatId, withAppButton(fmt(t.telegram.bot.inviteClosed, { group: group.name }), t.telegram.open));
    }
    return sendMessage(chatId, withAppButton(fmt(t.telegram.bot.invite, { group: group.name }), t.telegram.open, path));
  }

  return sendMessage(chatId, withAppButton(t.telegram.bot.welcome, t.telegram.open, path ?? undefined));
}

/** "Connect Telegram" from the profile: the one-time token proves which account asked for it. */
async function connect(chatId: number, from: From, token: string) {
  const userId = await consumeLinkToken(token);
  if (!userId) {
    const t = getDictionary(localeFromTelegram(from.language_code));
    return sendMessage(chatId, { text: t.telegram.bot.linkExpired });
  }
  const result = await linkTelegram(userId, from, chatId);
  const { t, name } = await context(from);
  if (result === "taken") return sendMessage(chatId, { text: t.telegram.bot.linkTaken });
  return sendMessage(chatId, withAppButton(fmt(t.telegram.bot.linked, { name }), t.telegram.open));
}
