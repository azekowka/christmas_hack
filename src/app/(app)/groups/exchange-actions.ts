"use server";

import { z } from "zod";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import type { ActionState } from "@/lib/errors";
import { getMyExchange } from "@/lib/groups";
import { GIFT_PHOTOS } from "@/lib/photos";
import { assertUuid, fail, refreshGroup, sendEmailsLater } from "./action-utils";

/* ------------------------------------------------------------------ */
/* Thanks + gift photo (recipient → anonymous Santa)                   */
/* ------------------------------------------------------------------ */

/**
 * The browser has already uploaded the (re-encoded) photo into the pair's
 * private folder — storage policies allow that only to the recipient. Here
 * we check the file really is there, save the note and drop older photos.
 */
export async function saveThanks(groupId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  assertUuid(groupId);
  const t = await getT();
  const { supabase } = await requireUser();
  const exchange = await getMyExchange(groupId);
  const folder = exchange.as_recipient?.thread_id;
  if (!folder) return { error: t.errors.no_assignment };

  const message = String(formData.get("message") ?? "").trim().slice(0, 1000);
  const photo = String(formData.get("photo_path") ?? "").trim() || null;

  const { data: files } = await supabase.storage.from(GIFT_PHOTOS).list(folder);
  const existing = new Set((files ?? []).map((f) => `${folder}/${f.name}`));
  if (photo && (!new RegExp(`^${folder}/[A-Za-z0-9-]{1,64}\\.webp$`).test(photo) || !existing.has(photo))) {
    return { error: t.errors.photo_upload };
  }

  const { error } = await supabase.rpc("send_thanks", {
    p_group_id: groupId,
    p_message: message,
    p_photo_path: photo ?? "",
  });
  if (error) return fail(error);

  const stale = [...existing].filter((p) => p !== photo);
  if (stale.length) await supabase.storage.from(GIFT_PHOTOS).remove(stale);

  sendEmailsLater();
  refreshGroup(groupId);
  return { ok: true, message: t.thanks.done };
}

/* ------------------------------------------------------------------ */
/* Anonymous delivery                                                  */
/* ------------------------------------------------------------------ */

const deliverySchema = z.object({
  method: z.enum(["in_person", "office", "pickup_point", "address"]),
  details: z
    .string()
    .trim()
    .max(500)
    .transform((v) => (v === "" ? null : v)),
});

/** Recipient: how I want to get the gift (readable by me and my Santa only). */
export async function saveDelivery(groupId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  assertUuid(groupId);
  const t = await getT();
  const { user, supabase } = await requireUser();
  const parsed = deliverySchema.safeParse({
    method: formData.get("method"),
    details: formData.get("details") ?? "",
  });
  if (!parsed.success) return { error: t.errors.validation };

  // update-then-insert: the key columns are not updatable, so no upsert
  const { data: updated, error } = await supabase
    .from("delivery_preferences")
    .update(parsed.data)
    .eq("group_id", groupId)
    .eq("user_id", user.id)
    .select("user_id");
  if (error) return fail(error);
  if (!updated?.length) {
    const { error: insertError } = await supabase
      .from("delivery_preferences")
      .insert({ group_id: groupId, user_id: user.id, ...parsed.data });
    if (insertError) return fail(insertError);
  }
  refreshGroup(groupId);
  return { ok: true, message: t.common.saved };
}

/** Santa: "the gift is on its way / left at …" — the recipient gets the note and a pickup code. */
export async function markGiftSent(groupId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  assertUuid(groupId);
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("mark_gift_sent", {
    p_group_id: groupId,
    p_sent: true,
    p_note: String(formData.get("note") ?? "").slice(0, 500),
  });
  if (error) return fail(error);
  sendEmailsLater();
  refreshGroup(groupId);
  return { ok: true };
}

export async function unmarkGiftSent(groupId: string): Promise<ActionState> {
  assertUuid(groupId);
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("mark_gift_sent", { p_group_id: groupId, p_sent: false });
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}
