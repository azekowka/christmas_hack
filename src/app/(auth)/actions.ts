"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { LOCALES, type Locale } from "@/i18n";
import { getLocale, getT } from "@/i18n/server";
import { safeNext } from "@/lib/auth";
import { authErrorKey } from "@/lib/auth/errors";
import { auth } from "@/lib/auth/server";
import { serverEnv } from "@/lib/env";
import type { ActionState } from "@/lib/errors";
import { isAllowedPhone, normalizePhone } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";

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

/** The language chosen in the profile follows the user to this browser. */
async function applyProfileLocale(userId: string) {
  const { data } = await createAdminClient().from("profiles").select("locale").eq("id", userId).single();
  const locale = data?.locale as Locale | undefined;
  if (locale && LOCALES.includes(locale)) {
    (await cookies()).set("locale", locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  }
}

const errorState = async (error: unknown): Promise<ActionState> => {
  const t = await getT();
  return { error: (t.errors as Record<string, string>)[authErrorKey(error)] ?? t.errors.unknown };
};

export async function login(_: ActionState, formData: FormData): Promise<ActionState> {
  const t = await getT();
  const parsed = z
    .object({ email, password: z.string().min(1) })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: t.errors.invalid_credentials };

  let userId: string;
  try {
    const res = await auth.api.signInEmail({ body: parsed.data, headers: await headers() });
    userId = res.user.id;
  } catch (error) {
    return errorState(error);
  }
  await applyProfileLocale(userId);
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
  let signedIn = false;
  try {
    const res = await auth.api.signUpEmail({
      body: {
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
        locale: await getLocale(),
        callbackURL: `${await origin()}/auth/after?next=${encodeURIComponent(next)}`,
      },
      headers: await headers(),
    });
    signedIn = Boolean(res.token);
  } catch (error) {
    return errorState(error);
  }

  if (signedIn) redirect(next);
  // Same answer for new and already registered addresses (no user enumeration).
  return { ok: true, message: parsed.data.email };
}

export async function forgotPassword(_: ActionState, formData: FormData): Promise<ActionState> {
  const t = await getT();
  const parsed = email.safeParse(formData.get("email"));
  if (!parsed.success) return { error: t.errors.validation };
  await auth.api
    .requestPasswordReset({ body: { email: parsed.data, redirectTo: `${await origin()}/reset-password` } })
    .catch((e) => console.error("[auth] reset request failed", (e as Error).message));
  // Same answer whether or not the account exists (no user enumeration).
  return { ok: true };
}

export async function resetPassword(_: ActionState, formData: FormData): Promise<ActionState> {
  const t = await getT();
  const parsed = password.safeParse(formData.get("password"));
  if (!parsed.success) return { error: t.errors.weak_password };
  const token = String(formData.get("token") ?? "");
  if (!token) return { error: t.auth.callbackError };
  try {
    await auth.api.resetPassword({ body: { newPassword: parsed.data, token } });
  } catch (error) {
    const state = await errorState(error);
    return state.error === t.errors.unknown ? { error: t.auth.callbackError } : state;
  }
  redirect("/login?reset=1");
}

/** Step 1 of phone sign-in: send a code to the number's Telegram. */
export async function sendPhoneCode(_: ActionState, formData: FormData): Promise<ActionState> {
  const t = await getT();
  const phone = normalizePhone(String(formData.get("phone") ?? ""));
  if (!phone || !isAllowedPhone(phone)) return { error: t.errors.phone_invalid };
  try {
    await auth.api.sendPhoneNumberOTP({ body: { phoneNumber: phone } });
  } catch (error) {
    return errorState(error);
  }
  return { ok: true, message: phone };
}

/** Step 2: check the code; signs in (or signs up) the owner of the number. */
export async function verifyPhoneCode(_: ActionState, formData: FormData): Promise<ActionState> {
  const t = await getT();
  const phone = normalizePhone(String(formData.get("phone") ?? ""));
  const code = String(formData.get("code") ?? "").replace(/\D/g, "");
  if (!phone || code.length !== 6) return { error: t.errors.invalid_otp, message: phone ?? undefined };

  let userId: string;
  try {
    const res = await auth.api.verifyPhoneNumber({
      body: { phoneNumber: phone, code },
      headers: await headers(),
    });
    if (!res.user) return { error: t.errors.invalid_otp, message: phone };
    userId = res.user.id;
  } catch (error) {
    return { ...(await errorState(error)), message: phone };
  }
  await applyProfileLocale(userId);
  redirect(safeNext(formData.get("next")));
}

export async function logout() {
  await auth.api.signOut({ headers: await headers() }).catch(() => undefined);
  redirect("/");
}
