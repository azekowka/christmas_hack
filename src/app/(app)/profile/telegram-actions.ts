"use server";

import { revalidatePath } from "next/cache";
import { fmt } from "@/i18n";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { serverEnv } from "@/lib/env";
import type { ActionState } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { createLinkToken, isTelegramOnly } from "@/lib/telegram/accounts";
import { sendMessage, withAppButton } from "@/lib/telegram/bot";
import { botLink, linkStartParam } from "@/lib/telegram/links";

/** "Connect Telegram": a one-time deep link; the bot links the account when the user presses Start. */
export async function startTelegramLink(): Promise<{ url?: string; error?: string }> {
  const t = await getT();
  const { user } = await requireUser();
  const telegram = serverEnv.telegram();
  if (!telegram) return { error: t.errors.telegram_unavailable };
  try {
    return { url: botLink(telegram.username, linkStartParam(await createLinkToken(user.id))) };
  } catch (e) {
    console.error("[telegram] link token failed", (e as Error).message);
    return { error: t.errors.unknown };
  }
}

export async function setTelegramNotifications(enabled: boolean): Promise<ActionState> {
  const t = await getT();
  const { user, supabase } = await requireUser();
  const { error } = await supabase
    .from("telegram_accounts")
    .update({ notifications: enabled === true })
    .eq("user_id", user.id);
  if (error) return { error: t.errors.unknown };
  revalidatePath("/profile");
  return { ok: true };
}

/** RLS refuses this for Telegram-only accounts as well: Telegram is their only way in. */
export async function unlinkTelegram(): Promise<ActionState> {
  const t = await getT();
  const { user, supabase } = await requireUser();
  if (isTelegramOnly(user)) return { error: t.telegram.onlyLogin };
  const { error } = await supabase.from("telegram_accounts").delete().eq("user_id", user.id);
  if (error) return { error: t.errors.unknown };
  revalidatePath("/profile");
  return { ok: true };
}

/** After the user allowed messages in Telegram — confirmed by actually writing to them. */
export async function confirmTelegramChat(): Promise<ActionState> {
  const t = await getT();
  const { user, profile, supabase } = await requireUser();
  const { data: account } = await supabase
    .from("telegram_accounts")
    .select("telegram_user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!account || !serverEnv.telegram()) return { error: t.errors.telegram_unavailable };
  try {
    await sendMessage(
      account.telegram_user_id,
      withAppButton(fmt(t.telegram.bot.welcomeBack, { name: profile.display_name }), t.telegram.open),
    );
  } catch {
    return { error: t.telegram.botBlocked };
  }
  await createAdminClient()
    .from("telegram_accounts")
    .update({ telegram_chat_id: account.telegram_user_id })
    .eq("user_id", user.id);
  revalidatePath("/profile");
  return { ok: true };
}
