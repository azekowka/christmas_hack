"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { fmt } from "@/i18n";
import { getI18n, getT } from "@/i18n/server";
import { giftPicksEnabled, pickGifts, type GiftPick } from "@/lib/ai/gift-picks";
import { maskEnabled, maskMessage } from "@/lib/ai/mask";
import { requireUser } from "@/lib/auth";
import { stampPendingProofs } from "@/lib/draw/proof";
import { runDraw } from "@/lib/draw/run";
import { errorMessage, type ActionState } from "@/lib/errors";
import { zonedLocalToUtcIso } from "@/lib/format";
import { rankLikes } from "@/lib/gifts/deck";
import { withAi } from "@/lib/gifts/ai-service";
import { loadSwipes } from "@/lib/gifts/profile";
import { isUuid } from "@/lib/groups";
import { catalogKey, fetchProductPreview, parseShopLink, productPageUrl, type ProductPreview } from "@/lib/marketplace";
import { removeGiftPhotos } from "@/lib/photos";
import { isMarketplaceImage } from "@/lib/products/normalize";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertUuid, fail, fieldErrors, refreshGroup, sendEmailsLater } from "./action-utils";

/* ------------------------------------------------------------------ */
/* Group create / update / delete                                     */
/* ------------------------------------------------------------------ */

const groupSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(1000).optional().default(""),
  budget: z.coerce.number().int().positive().max(100_000_000),
  currency: z.enum(["KZT", "RUB", "USD", "EUR"]),
  // wall-clock time in the group's time zone, from <input type="datetime-local">
  draw_at_local: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
    .optional(),
  exchange_date: z.iso.date(),
  timezone: z.string().max(64).optional(),
});

function parseGroup(formData: FormData) {
  const raw = Object.fromEntries(formData);
  return groupSchema.safeParse({ ...raw, draw_at_local: raw.draw_at_local || undefined });
}

export async function createGroup(_: ActionState, formData: FormData): Promise<ActionState> {
  const t = await getT();
  const { supabase } = await requireUser();
  const parsed = parseGroup(formData);
  if (!parsed.success) {
    return { error: t.errors.validation, fieldErrors: fieldErrors(parsed.error.issues, t.errors.validation) };
  }
  const g = parsed.data;
  const timezone = g.timezone && isValidTimeZone(g.timezone) ? g.timezone : "Asia/Almaty";
  const drawAt = g.draw_at_local ? zonedLocalToUtcIso(g.draw_at_local, timezone) : null;
  if (!drawAt) return { error: t.errors.invalid_dates, fieldErrors: { draw_at_local: t.errors.invalid_dates } };

  const { data, error } = await supabase.rpc("create_group", {
    p_name: g.name,
    p_description: g.description,
    p_budget: g.budget,
    p_currency: g.currency,
    p_draw_at: drawAt,
    p_exchange_date: g.exchange_date,
    p_timezone: timezone,
  });
  if (error) return fail(error);
  revalidatePath("/groups");
  redirect(`/groups/${data}`);
}

export async function updateGroup(groupId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  assertUuid(groupId);
  const t = await getT();
  const { supabase } = await requireUser();
  const parsed = parseGroup(formData);
  if (!parsed.success) {
    return { error: t.errors.validation, fieldErrors: fieldErrors(parsed.error.issues, t.errors.validation) };
  }
  const g = parsed.data;
  const { data: current } = await supabase.from("groups").select("draw_at, timezone").eq("id", groupId).single();
  if (!current) return { error: t.errors.not_a_member };
  const drawAt = g.draw_at_local ? zonedLocalToUtcIso(g.draw_at_local, current.timezone) : current.draw_at;
  if (!drawAt) return { error: t.errors.invalid_dates };

  const { error } = await supabase.rpc("update_group", {
    p_group_id: groupId,
    p_name: g.name,
    p_description: g.description,
    p_budget: g.budget,
    p_currency: g.currency,
    p_draw_at: drawAt,
    p_exchange_date: g.exchange_date,
  });
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true, message: t.common.saved };
}

export async function deleteGroup(groupId: string): Promise<ActionState> {
  assertUuid(groupId);
  const { supabase } = await requireUser();
  // pair ids are only known to the service role; they name the gift-photo folders
  const { data: pairs } = await createAdminClient().from("assignments").select("id").eq("group_id", groupId);
  const { error } = await supabase.rpc("delete_group", { p_group_id: groupId });
  if (error) return fail(error);
  await removeGiftPhotos((pairs ?? []).map((p) => p.id));
  revalidatePath("/groups");
  redirect("/groups");
}

function isValidTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Membership                                                          */
/* ------------------------------------------------------------------ */

export async function joinByCode(_: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireUser();
  const code = String(formData.get("code") ?? "").slice(0, 32);
  const { data, error } = await supabase.rpc("join_group", { p_code: code });
  if (error) return fail(error);
  sendEmailsLater();
  revalidatePath("/groups");
  redirect(`/groups/${data}/wishlist?welcome=1`);
}

export async function leaveGroup(groupId: string): Promise<ActionState> {
  assertUuid(groupId);
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("leave_group", { p_group_id: groupId });
  if (error) return fail(error);
  sendEmailsLater();
  revalidatePath("/groups");
  redirect("/groups");
}

export async function removeMember(groupId: string, userId: string): Promise<ActionState> {
  assertUuid(groupId, userId);
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("remove_member", { p_group_id: groupId, p_user_id: userId });
  if (error) return fail(error);
  sendEmailsLater();
  refreshGroup(groupId);
  return { ok: true };
}

export async function regenerateInvite(groupId: string): Promise<ActionState> {
  assertUuid(groupId);
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("regenerate_invite_code", { p_group_id: groupId });
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Exclusions                                                          */
/* ------------------------------------------------------------------ */

export async function addExclusion(groupId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  assertUuid(groupId);
  const t = await getT();
  const { supabase } = await requireUser();
  const ids = [...new Set(formData.getAll("members").map(String))].filter(isUuid);
  if (ids.length < 2) return { error: t.settings.selectAtLeastTwo };

  const rows: { group_id: string; user_a: string; user_b: string }[] = [];
  for (let i = 0; i < ids.length; i++)
    for (let j = i + 1; j < ids.length; j++) {
      const [user_a, user_b] = [ids[i], ids[j]].sort();
      rows.push({ group_id: groupId, user_a, user_b });
    }
  // RLS: only the organizer, only before the draw
  const { error } = await supabase
    .from("exclusions")
    .upsert(rows, { onConflict: "group_id,user_a,user_b", ignoreDuplicates: true });
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}

export async function removeExclusion(groupId: string, exclusionId: string): Promise<ActionState> {
  assertUuid(groupId, exclusionId);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("exclusions").delete().eq("id", exclusionId).eq("group_id", groupId);
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Draw                                                                */
/* ------------------------------------------------------------------ */

export async function drawNow(groupId: string): Promise<ActionState> {
  assertUuid(groupId);
  const t = await getT();
  const { user, supabase } = await requireUser();

  // authorization: only an organizer of this group may start the draw
  const { data: me } = await supabase
    .from("group_members")
    .select("role")
    .eq("group_id", groupId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (me?.role !== "organizer") return { error: t.errors.not_organizer };

  const result = await runDraw(groupId, { automatic: false });
  if (!result.ok) {
    if (result.error === "impossible" && result.blocked?.length) {
      const { data: names } = await supabase.from("profiles").select("display_name").in("id", result.blocked);
      return {
        error: fmt(t.errors.impossible_blocked, {
          names: (names ?? []).map((n) => n.display_name).join(", "),
        }),
      };
    }
    return { error: errorMessage(t, result.error) };
  }
  sendEmailsLater();
  after(() => stampPendingProofs(groupId));
  refreshGroup(groupId);
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Statuses & reveal                                                   */
/* ------------------------------------------------------------------ */

export async function setGiftBought(groupId: string, value: boolean): Promise<ActionState> {
  assertUuid(groupId);
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("mark_gift_bought", { p_group_id: groupId, p_value: value });
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}

export async function setGiftReceived(groupId: string, value: boolean): Promise<ActionState> {
  assertUuid(groupId);
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("mark_gift_received", { p_group_id: groupId, p_value: value });
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}

export async function revealMyself(groupId: string): Promise<ActionState> {
  assertUuid(groupId);
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("reveal_myself", { p_group_id: groupId });
  if (error) return fail(error);
  sendEmailsLater();
  refreshGroup(groupId);
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Wishlist                                                            */
/* ------------------------------------------------------------------ */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v));

const itemSchema = z.object({
  title: z.string().trim().min(1).max(200),
  comment: optionalText(1000),
  url: z
    .string()
    .trim()
    .max(2000)
    .transform((v) => (v === "" ? null : v))
    .refine((v) => v === null || /^https?:\/\/\S+$/i.test(v), "url"),
  // filled by the link preview; the DB re-checks the image host
  image_url: z
    .string()
    .transform((v) => (v === "" ? null : v))
    .refine((v) => v === null || isMarketplaceImage(v), "url"),
  price: z.coerce.number().int().min(0).max(100_000_000).transform((v) => v || null),
  currency: z.enum(["", "KZT", "RUB"]).transform((v) => v || null),
});

export async function addWishlistItem(groupId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  assertUuid(groupId);
  const t = await getT();
  const { user, supabase } = await requireUser();
  // a WB article number typed instead of a link becomes the product page
  const rawUrl = String(formData.get("url") ?? "").trim();
  const article = rawUrl && !/^https?:\/\//i.test(rawUrl) ? parseShopLink(rawUrl) : null;
  const parsed = itemSchema.safeParse({
    title: formData.get("title") ?? "",
    comment: formData.get("comment") ?? "",
    url: article ? productPageUrl(article) : rawUrl,
    image_url: formData.get("image_url") ?? "",
    price: formData.get("price") ?? "",
    currency: formData.get("currency") ?? "",
  });
  if (!parsed.success) {
    return { error: t.errors.validation, fieldErrors: fieldErrors(parsed.error.issues, t.errors.validation) };
  }
  const { count } = await supabase
    .from("wishlist_items")
    .select("id", { count: "exact", head: true })
    .eq("group_id", groupId)
    .eq("user_id", user.id);
  if ((count ?? 0) >= 30) return { error: t.errors.rate_limited };

  const { error } = await supabase
    .from("wishlist_items")
    .insert({ group_id: groupId, user_id: user.id, position: count ?? 0, ...parsed.data });
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}

// shortcut: in-memory per server instance, fine until someone scripts it
const previewHits = new Map<string, number[]>();

export async function previewProductLink(url: string): Promise<{ preview?: ProductPreview; url?: string; error?: string }> {
  const t = await getT();
  const { user, supabase } = await requireUser();
  const now = Date.now();
  const hits = (previewHits.get(user.id) ?? []).filter((at) => now - at < 60_000);
  if (hits.length >= 20) return { error: t.errors.rate_limited };
  previewHits.set(user.id, [...hits, now]);
  const raw = String(url).slice(0, 2000);
  const link = parseShopLink(raw);
  if (!link) return { error: t.wishlist.previewUnsupported };
  // a bare article number becomes a real link, so the Santa can open it
  const pageUrl = /^https?:\/\//i.test(raw.trim()) ? undefined : productPageUrl(link);
  let preview = await fetchProductPreview(raw).catch((e) => {
    console.error("[preview]", e);
    return null;
  });
  // products found by the gift search are already in our catalog: use them when the shop gives us less
  const key = catalogKey(link);
  if (key && !(preview?.imageUrl && preview.price)) {
    const { data } = await supabase
      .from("marketplace_products")
      .select("title, image_url, price, currency")
      .eq("key", key)
      .maybeSingle();
    if (data) {
      preview = {
        title: data.title.slice(0, 200),
        imageUrl: data.image_url,
        price: data.price,
        currency: data.price ? (data.currency === "KZT" ? "KZT" : "RUB") : null,
      };
    }
  }
  return preview ? { preview, url: pageUrl } : { error: t.wishlist.previewFailed };
}

export async function deleteWishlistItem(groupId: string, itemId: string): Promise<ActionState> {
  assertUuid(groupId, itemId);
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("wishlist_items").delete().eq("id", itemId).eq("user_id", user.id);
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}

export async function saveWishlistInfo(groupId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  assertUuid(groupId);
  const t = await getT();
  const { user, supabase } = await requireUser();
  const parsed = z
    .object({ interests: optionalText(1000), sizes: optionalText(300), dont_gift: optionalText(1000) })
    .safeParse({
      interests: formData.get("interests") ?? "",
      sizes: formData.get("sizes") ?? "",
      dont_gift: formData.get("dont_gift") ?? "",
    });
  if (!parsed.success) return { error: t.errors.validation };
  // the row is created together with the membership; RLS limits this to my own wishlist
  const { error } = await supabase
    .from("wishlists")
    .update(parsed.data)
    .eq("group_id", groupId)
    .eq("user_id", user.id);
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true, message: t.common.saved };
}

/* ------------------------------------------------------------------ */
/* Chat                                                                */
/* ------------------------------------------------------------------ */

export type ChatMessage = { id: string; sender_side: "santa" | "recipient"; body: string; created_at: string };

export async function sendChatMessage(
  groupId: string,
  as: "santa" | "recipient",
  body: string,
): Promise<{ message?: ChatMessage; error?: string }> {
  assertUuid(groupId);
  if (as !== "santa" && as !== "recipient") throw new Error("invalid side");
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("send_message", {
    p_group_id: groupId,
    p_as: as,
    p_body: String(body).slice(0, 2000),
  });
  if (error) return { error: (await fail(error)).error };
  sendEmailsLater();
  return {
    message: { id: data.id, sender_side: data.sender_side, body: data.body, created_at: data.created_at },
  };
}

// shortcut: in-memory per server instance, move to the db if someone burns the key
const maskHits = new Map<string, number[]>();

export async function maskChatMessage(groupId: string, body: string): Promise<{ text?: string; removedIdentity?: boolean; error?: string }> {
  assertUuid(groupId);
  const text = String(body).trim().slice(0, 2000);
  const { user, supabase } = await requireUser();
  const t = await getT();
  if (!text || !maskEnabled()) return { error: t.chat.maskFailed };

  const { data: mine } = await supabase.from("assignments").select("id").eq("group_id", groupId).eq("giver_id", user.id).maybeSingle();
  if (!mine) throw new Error("not santa here");

  const now = Date.now();
  const hits = (maskHits.get(user.id) ?? []).filter((at) => now - at < 60_000);
  if (hits.length >= 10) return { error: t.chat.maskRateLimited };
  maskHits.set(user.id, [...hits, now]);

  try {
    return await maskMessage(text);
  } catch (e) {
    console.error("[mask]", e);
    return { error: t.chat.maskFailed };
  }
}

export async function markChatRead(groupId: string, as: "santa" | "recipient") {
  if (!isUuid(groupId) || (as !== "santa" && as !== "recipient")) return;
  const { supabase } = await requireUser();
  await supabase.rpc("mark_thread_read", { p_group_id: groupId, p_as: as });
}

/* ------------------------------------------------------------------ */
/* Grinch (White Elephant bonus round)                                 */
/* ------------------------------------------------------------------ */

const GRINCH_OPS = {
  launch: "grinch_open_round",
  start: "grinch_start",
  finish: "grinch_finish",
  remove: "grinch_remove_gift",
} as const;

export async function grinchOp(groupId: string, op: keyof typeof GRINCH_OPS): Promise<ActionState> {
  assertUuid(groupId);
  if (!(op in GRINCH_OPS)) throw new Error("invalid op");
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc(GRINCH_OPS[op], { p_group_id: groupId });
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}

export async function grinchMove(groupId: string, move: "open" | "steal", giftId: string): Promise<ActionState> {
  assertUuid(groupId, giftId);
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc(move === "steal" ? "grinch_steal" : "grinch_open_gift", {
    p_group_id: groupId,
    p_gift_id: giftId,
  });
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}

const grinchGiftSchema = z.object({
  title: z.string().trim().min(1).max(120),
  wrapping: z.string().trim().min(1).max(80),
});

export async function grinchAddGift(groupId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  assertUuid(groupId);
  const t = await getT();
  const parsed = grinchGiftSchema.safeParse({ title: formData.get("title") ?? "", wrapping: formData.get("wrapping") ?? "" });
  if (!parsed.success) return { error: t.errors.validation };
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("grinch_add_gift", {
    p_group_id: groupId,
    p_title: parsed.data.title,
    p_wrapping: parsed.data.wrapping,
  });
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Gift picks from Kaspi / Wildberries                                 */
/* ------------------------------------------------------------------ */

export async function suggestGifts(groupId: string): Promise<{ picks?: GiftPick[]; error?: string }> {
  assertUuid(groupId);
  const { t, locale } = await getI18n();
  const { user, supabase } = await requireUser();
  if (!giftPicksEnabled()) return { error: t.picks.failed };

  // RLS: only my own assignment, and only my recipient's wishlist and swipes
  const { data: mine } = await supabase.from("assignments").select("receiver_id").eq("group_id", groupId).eq("giver_id", user.id).maybeSingle();
  if (!mine) return { error: t.errors.no_assignment };

  const [{ data: group }, { data: items }, { data: info }, swipes] = await Promise.all([
    supabase.from("groups").select("budget, currency").eq("id", groupId).single(),
    supabase.from("wishlist_items").select("title, comment").eq("group_id", groupId).eq("user_id", mine.receiver_id).order("position"),
    supabase.from("wishlists").select("interests, sizes, dont_gift").eq("group_id", groupId).eq("user_id", mine.receiver_id).maybeSingle(),
    loadSwipes(supabase, groupId, mine.receiver_id),
  ]);
  if (!group) return { error: t.errors.unknown };
  // shared AI limits (per user per hour + whole app per day) live in take_ai_slot
  const res = await withAi({ supabase, t, locale }, "product_picks", () =>
    pickGifts({
      budget: group.budget,
      currency: group.currency,
      items: items ?? [],
      interests: info?.interests ?? null,
      sizes: info?.sizes ?? null,
      dontGift: info?.dont_gift ?? null,
      liked: rankLikes(swipes).slice(0, 12).map((s) => (s.verdict === "superlike" ? `★ ${s.title}` : s.title)),
      disliked: swipes.filter((s) => s.verdict === "dislike").slice(-12).map((s) => s.title),
    }),
  );
  if (!res.ok) return { error: res.error };
  return res.data.length ? { picks: res.data } : { error: t.picks.nothing };
}
