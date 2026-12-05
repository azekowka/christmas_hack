import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/** The bot may write to this Telegram user (they pressed Start or allowed messages in the Mini App). */
export async function rememberChat(telegramId: number | string, chatId: number) {
  const { error } = await createAdminClient()
    .from("telegram_chats")
    .upsert({ telegram_id: String(telegramId), chat_id: chatId, notifications: true, updated_at: new Date().toISOString() });
  if (error) console.error("[telegram] remember chat", error.message);
}

/** Bot blocked, account deleted on Telegram's side, or a 403 on delivery. */
export async function forgetChat(telegramId: number | string) {
  await createAdminClient().from("telegram_chats").delete().eq("telegram_id", String(telegramId));
}

export async function forgetChatById(chatId: number) {
  await createAdminClient().from("telegram_chats").delete().eq("chat_id", chatId);
}

export async function setChatNotifications(telegramId: number | string, on: boolean) {
  await createAdminClient().from("telegram_chats").update({ notifications: on }).eq("telegram_id", String(telegramId));
}
