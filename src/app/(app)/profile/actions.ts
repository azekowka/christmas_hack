"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { errorCode, errorMessage, type ActionState } from "@/lib/errors";
import { processEmailQueue } from "@/lib/notifications/email";
import { removeGiftPhotos } from "@/lib/photos";
import { createAdminClient } from "@/lib/supabase/admin";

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
 * Deletes the account and all personal data:
 *  1. hands over / deletes the user's groups and repairs drawn pairs,
 *  2. removes avatar and gift photos,
 *  3. deletes the auth user — profile, wishlists, messages and
 *     notifications go with it via ON DELETE CASCADE.
 */
export async function deleteAccount(_: ActionState, formData: FormData): Promise<ActionState> {
  const t = await getT();
  const { user, supabase } = await requireUser();
  if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== t.profile.deleteConfirmWord) {
    return { error: t.errors.confirm_word };
  }

  const admin = createAdminClient();
  // photos of gifts I received (my pictures) go before the pairs are rebuilt
  const { data: received } = await admin.from("assignments").select("id").eq("receiver_id", user.id);
  await removeGiftPhotos((received ?? []).map((a) => a.id));
  const { error: prepError } = await admin.rpc("prepare_account_deletion", { p_user_id: user.id });
  if (prepError) {
    console.error("[delete-account] prepare failed", prepError.message);
    return { error: t.errors.unknown };
  }
  const { data: files } = await admin.storage.from(AVATAR_BUCKET).list(user.id);
  if (files?.length) await admin.storage.from(AVATAR_BUCKET).remove(files.map((f) => `${user.id}/${f.name}`));

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    console.error("[delete-account] delete failed", error.message);
    return { error: t.errors.unknown };
  }
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  // others may have been notified (new recipient, organizer handover)
  after(async () => {
    await processEmailQueue().catch((e) => console.error("[email]", e));
  });
  redirect("/?deleted=1");
}
