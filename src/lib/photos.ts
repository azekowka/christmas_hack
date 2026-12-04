import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { createAdminClient } from "@/lib/supabase/admin";

const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** Private bucket; objects live at <assignment_id>/<random>.webp */
export const GIFT_PHOTOS = "gift-photos";

/**
 * Short-lived URLs for gift photos, signed as the current user — storage
 * policies decide which of them this user may see.
 */
export async function signGiftPhotos(
  supabase: SupabaseClient<Database>,
  paths: (string | null | undefined)[],
): Promise<Map<string, string>> {
  const list = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  if (list.length === 0) return new Map();
  const { data } = await supabase.storage.from(GIFT_PHOTOS).createSignedUrls(list, 60 * 60);
  return new Map(
    (data ?? []).flatMap((d) => (d.path && d.signedUrl && !d.error ? [[d.path, d.signedUrl] as const] : [])),
  );
}

async function removeFolders(folders: string[]) {
  const admin = createAdminClient();
  for (const folder of folders) {
    const { data: files } = await admin.storage.from(GIFT_PHOTOS).list(folder);
    if (files?.length) await admin.storage.from(GIFT_PHOTOS).remove(files.map((f) => `${folder}/${f.name}`));
  }
}

/** Deletes the photos of the given pairs right away (group or account deletion). */
export async function removeGiftPhotos(assignmentIds: string[]) {
  if (assignmentIds.length) await removeFolders(assignmentIds);
}

/**
 * Pairs disappear when people leave or groups are deleted; their photos
 * must go too. Removes every folder whose pair no longer exists.
 */
export async function removeOrphanGiftPhotos(): Promise<number> {
  const admin = createAdminClient();
  const { data: entries } = await admin.storage.from(GIFT_PHOTOS).list("", { limit: 1000 });
  const folders = (entries ?? []).filter((e) => !e.id).map((e) => e.name);
  if (folders.length === 0) return 0;
  const ids = folders.filter(isUuid);
  const { data: alive } = ids.length ? await admin.from("assignments").select("id").in("id", ids) : { data: [] };
  const keep = new Set((alive ?? []).map((a) => a.id));
  const orphans = folders.filter((f) => !keep.has(f));
  await removeFolders(orphans);
  return orphans.length;
}
