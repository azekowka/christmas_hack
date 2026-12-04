"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { LOCALES, type Locale } from "@/i18n";
import { getLocale, getT } from "@/i18n/server";
import { safeNext } from "@/lib/auth";
import { localeCookieOptions, TELEGRAM_COOKIE } from "@/lib/cookie-options";
import { serverEnv } from "@/lib/env";
import type { ActionState } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

async function origin() {
  const h = await headers();
  return h.get("origin") ?? serverEnv.siteUrl();
}

const email = z.string().trim().toLowerCase().pipe(z.email());
const password = z
  .string()
  .min(8)
  .max(72)
  .regex(/[A-Za-zА-Яа-яЁё]/)
  .regex(/\d/);

function authErrorKey(error: { code?: string; message: string }) {
  const code = error.code ?? "";
  if (code === "invalid_credentials" || /invalid login/i.test(error.message)) return "invalid_credentials";
  if (code === "email_not_confirmed") return "email_not_confirmed";
  if (code === "user_already_exists" || code === "email_exists") return "email_taken";
  if (code === "weak_password") return "weak_password";
  if (code.includes("rate_limit") || /rate limit/i.test(error.message)) return "rate_limited";
  return "unknown";
}

export async function login(_: ActionState, formData: FormData): Promise<ActionState> {
  const t = await getT();
  const parsed = z
    .object({ email, password: z.string().min(1) })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: t.errors.invalid_credentials };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: (t.errors as Record<string, string>)[authErrorKey(error)] ?? t.errors.unknown };

  // the language chosen in the profile follows the user to this browser
  const { data: profile } = await supabase.from("profiles").select("locale").eq("id", data.user.id).single();
  const locale = profile?.locale as Locale | undefined;
  if (locale && LOCALES.includes(locale)) {
    const cookieStore = await cookies();
    cookieStore.set("locale", locale, localeCookieOptions(cookieStore.has(TELEGRAM_COOKIE)));
  }

  redirect(safeNext(formData.get("next")));
}

export async function register(_: ActionState, formData: FormData): Promise<ActionState> {
  const t = await getT();
  const parsed = z
    .object({
      name: z.string().trim().min(1).max(60),
      email,
      password,
      consent: z.literal("on"),
    })
    .safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0]);
      fieldErrors[key] ??= key === "password" ? t.errors.weak_password : t.errors.validation;
    }
    return { error: t.errors.validation, fieldErrors };
  }

  const next = safeNext(formData.get("next"));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { display_name: parsed.data.name, locale: await getLocale() },
      emailRedirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) return { error: (t.errors as Record<string, string>)[authErrorKey(error)] ?? t.errors.unknown };

  // Supabase returns a user without identities for an already registered e-mail
  if (data.user && data.user.identities?.length === 0) return { error: t.errors.email_taken };

  if (data.session) redirect(next);
  return { ok: true, message: parsed.data.email };
}

export async function forgotPassword(_: ActionState, formData: FormData): Promise<ActionState> {
  const t = await getT();
  const parsed = email.safeParse(formData.get("email"));
  if (!parsed.success) return { error: t.errors.validation };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${await origin()}/auth/callback?next=/reset-password`,
  });
  // Same answer whether or not the account exists (no user enumeration).
  return { ok: true };
}

export async function resetPassword(_: ActionState, formData: FormData): Promise<ActionState> {
  const t = await getT();
  const parsed = password.safeParse(formData.get("password"));
  if (!parsed.success) return { error: t.errors.weak_password };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data });
  if (error) return { error: (t.errors as Record<string, string>)[authErrorKey(error)] ?? t.errors.unknown };
  redirect("/groups");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
