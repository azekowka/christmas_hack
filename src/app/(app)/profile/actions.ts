"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { authErrorKey } from "@/lib/auth/errors";
import { auth } from "@/lib/auth/server";
import { errorCode, errorMessage, type ActionState } from "@/lib/errors";
import { processEmailQueue } from "@/lib/notifications/email";

const AVATAR_BUCKET = "avatars";

export async function updateProfile(_: ActionState, formData: FormData): Promise<ActionState> {
  const t = await getT();
  const { user, supabase } = await requireUser();
  const parsed = z
    .object({ display_name: z.string().trim().min(1).max(60), email_notifications: z.boolean() })
    .safeParse({
      display_name: formData.get("display_name") ?? "",
      email_notifications: formData.get("email_notifications") === "on",
    });
  if (!parsed.success) return { error: t.errors.validation, fieldErrors: { display_name: t.errors.validation } };
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", user.id);
  if (error) return { error: errorMessage(t, errorCode(error)) };
  revalidatePath("/", "layout");
  return { ok: true, message: t.common.saved };
}

/**
 * Called after the browser uploaded a resized avatar to avatars/<uid>/<file>.
 * Storage policies already restrict uploads to the user's own folder; here we
 * only accept a path inside that folder and clean up older files.
 */
export async function setAvatar(path: string): Promise<ActionState> {
  const t = await getT();
  const { user, supabase } = await requireUser();
  if (typeof path !== "string" || !new RegExp(`^${user.id}/[\\w-]+\\.webp$`).test(path)) {
    return { error: t.errors.avatar_upload };
  }
  const { data: files } = await supabase.storage.from(AVATAR_BUCKET).list(user.id);
  if (!files?.some((f) => `${user.id}/${f.name}` === path)) return { error: t.errors.avatar_upload };

  const { data: pub } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path);
  const { error } = await supabase.from("profiles").update({ avatar_url: pub.publicUrl }).eq("id", user.id);
  if (error) return { error: t.errors.avatar_upload };

  const stale = files.map((f) => `${user.id}/${f.name}`).filter((p) => p !== path);
  if (stale.length) await supabase.storage.from(AVATAR_BUCKET).remove(stale);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function removeAvatar(): Promise<ActionState> {
  const { user, supabase } = await requireUser();
  const { data: files } = await supabase.storage.from(AVATAR_BUCKET).list(user.id);
  if (files?.length) await supabase.storage.from(AVATAR_BUCKET).remove(files.map((f) => `${user.id}/${f.name}`));
  await supabase.from("profiles").update({ avatar_url: null }).eq("id", user.id);
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Deletes the account and all personal data. Better Auth runs the clean-up
 * (hand over groups, repair draw chains, remove photos — see
 * prepareAccountDeletion in lib/auth/server.ts) and then deletes the user;
 * profile, wishlists, messages and notifications go with it via ON DELETE CASCADE.
 */
export async function deleteAccount(_: ActionState, formData: FormData): Promise<ActionState> {
  const t = await getT();
  await requireUser();
  if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== t.profile.deleteConfirmWord) {
    return { error: t.errors.confirm_word };
  }

  try {
    await auth.api.deleteUser({ body: {}, headers: await headers() });
  } catch (error) {
    console.error("[delete-account] failed", (error as Error).message);
    return { error: t.errors.unknown };
  }
  // others may have been notified (new recipient, organizer handover)
  after(async () => {
    await processEmailQueue().catch((e) => console.error("[email]", e));
  });
  redirect("/?deleted=1");
}

/** Adds e-mail + password sign-in to an account created with a phone, Telegram or Google. */
export async function addEmailLogin(_: ActionState, formData: FormData): Promise<ActionState> {
  const t = await getT();
  const { user } = await requireUser();
  const parsed = z
    .object({
      email: z.string().trim().toLowerCase().pipe(z.email()),
      password: z.string().min(8).max(72).regex(/[A-Za-zА-Яа-яЁё]/).regex(/\d/),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: t.errors.validation };

  const h = await headers();
  try {
    if (parsed.data.email !== user.email) {
      await auth.api.changeEmail({ body: { newEmail: parsed.data.email, callbackURL: "/profile" }, headers: h });
    }
    await auth.api.setPassword({ body: { newPassword: parsed.data.password }, headers: h });
  } catch (error) {
    return { error: (t.errors as Record<string, string>)[authErrorKey(error)] ?? t.errors.unknown };
  }
  revalidatePath("/profile");
  return { ok: true, message: parsed.data.email };
}
