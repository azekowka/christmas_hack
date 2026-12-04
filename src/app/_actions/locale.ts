"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { LOCALES, type Locale } from "@/i18n";
import { getCurrentUser } from "@/lib/auth";
import { localeCookieOptions, TELEGRAM_COOKIE } from "@/lib/cookie-options";
import { createClient } from "@/lib/supabase/server";

/** Switches the UI language: a cookie for this browser, the profile for e-mails and other devices. */
export async function setLocale(locale: Locale) {
  if (!LOCALES.includes(locale)) return;
  const cookieStore = await cookies();
  cookieStore.set("locale", locale, localeCookieOptions(cookieStore.has(TELEGRAM_COOKIE)));
  const user = await getCurrentUser();
  if (user) {
    const supabase = await createClient();
    await supabase.from("profiles").update({ locale }).eq("id", user.id);
  }
  revalidatePath("/", "layout");
}
