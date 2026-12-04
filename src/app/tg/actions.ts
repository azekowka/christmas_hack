"use server";

import { cookies } from "next/headers";
import { redirect, RedirectType } from "next/navigation";
import { LOCALES, type Locale } from "@/i18n";
import { getT } from "@/i18n/server";
import { getCurrentUser, safeNext } from "@/lib/auth";
import { localeCookieOptions, TELEGRAM_COOKIE, telegramCookieOptions } from "@/lib/cookie-options";
import { serverEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  createTelegramUser,
  findTelegramAccount,
  linkTelegram,
  signInAs,
  touchTelegramAccount,
} from "@/lib/telegram/accounts";
import { verifyInitData, type InitData } from "@/lib/telegram/init-data";
import { localeFromTelegram, nameFromTelegram, startParamToPath } from "@/lib/telegram/links";

/**
 * Mini App sign-in. The browser sends the raw `Telegram.WebApp.initData`;
 * nothing it claims is trusted until verifyInitData has checked Telegram's
 * signature with the bot token. Success ends in a redirect.
 */

export type TelegramEntryResult = { error: string } | { unlinked: { name: string; current: string | null } };

type Verified = { error: "telegram_unavailable" | "telegram_invalid" } | { data: InitData };

async function verify(initData: unknown): Promise<Verified> {
  const telegram = serverEnv.telegram();
  if (!telegram) return { error: "telegram_unavailable" };
  const data = typeof initData === "string" ? verifyInitData(initData, telegram.botToken) : null;
  if (!data) return { error: "telegram_invalid" };
  // this browser is a Telegram web view: from now on cookies must also work in Telegram Web's iframe
  (await cookies()).set(TELEGRAM_COOKIE, "1", {
    ...telegramCookieOptions,
    path: "/",
    maxAge: 60 * 60 * 24 * 400,
  });
  return { data };
}

/** Where to go: the signed start parameter wins over the (unsigned) ?next=. */
const target = (data: InitData, next: unknown) => startParamToPath(data.startParam) ?? safeNext(next);

const chatIdOf = (data: InitData) => (data.user.allows_write_to_pm ? data.user.id : null);

async function finish(userId: string, path: string): Promise<never> {
  const { data: profile } = await createAdminClient().from("profiles").select("locale").eq("id", userId).single();
  if (profile && LOCALES.includes(profile.locale as Locale)) {
    (await cookies()).set("locale", profile.locale, localeCookieOptions(true));
  }
  // replace: Back must not return to /tg, which would sign in again
  redirect(path, RedirectType.replace);
}

/** On launch: signs in the account linked to this Telegram user, or asks how to continue. */
export async function telegramSignIn(initData: string, next: string): Promise<TelegramEntryResult> {
  const t = await getT();
  const verified = await verify(initData);
  if ("error" in verified) return { error: t.errors[verified.error] };
  const { data } = verified;

  const current = await getCurrentUser();
  const account = await findTelegramAccount(data.user.id);
  if (account) {
    await touchTelegramAccount(account, data.user, chatIdOf(data));
    if (current?.id !== account.user_id && !(await signInAs(account.user_id))) return { error: t.errors.unknown };
    return finish(account.user_id, target(data, next));
  }

  // first visit: speak the user's Telegram language unless they already picked one here
  const cookieStore = await cookies();
  if (!cookieStore.has("locale")) {
    cookieStore.set("locale", localeFromTelegram(data.user.language_code), localeCookieOptions(true));
  }

  let currentName: string | null = null;
  if (current) {
    const { data: profile } = await createAdminClient()
      .from("profiles")
      .select("display_name")
      .eq("id", current.id)
      .single();
    currentName = profile?.display_name ?? null;
  }
  return { unlinked: { name: nameFromTelegram(data.user), current: currentName } };
}

/** First visit: a new account that signs in with Telegram only. */
export async function telegramCreateAccount(initData: string, next: string): Promise<TelegramEntryResult> {
  const t = await getT();
  const verified = await verify(initData);
  if ("error" in verified) return { error: t.errors[verified.error] };
  const { data } = verified;

  let userId = (await findTelegramAccount(data.user.id))?.user_id;
  if (!userId) {
    try {
      userId = await createTelegramUser(data.user);
    } catch (e) {
      console.error("[telegram] sign-up failed", (e as Error).message);
      // a double tap may have created it a moment ago
      userId = (await findTelegramAccount(data.user.id))?.user_id;
      if (!userId) return { error: t.errors.unknown };
    }
  }
  if (!(await signInAs(userId))) return { error: t.errors.unknown };
  return finish(userId, target(data, next));
}

/** Signed in with e-mail inside Telegram: link this Telegram user to that account. */
export async function telegramLinkCurrent(initData: string, next: string): Promise<TelegramEntryResult> {
  const t = await getT();
  const verified = await verify(initData);
  if ("error" in verified) return { error: t.errors[verified.error] };
  const { data } = verified;

  const user = await getCurrentUser();
  if (!user) return { error: t.errors.not_authenticated };
  if ((await linkTelegram(user.id, data.user, chatIdOf(data))) === "taken") {
    return { error: t.errors.telegram_taken };
  }
  return finish(user.id, target(data, next));
}
