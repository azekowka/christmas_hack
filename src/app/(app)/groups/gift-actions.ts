"use server";

import { z } from "zod";
import { getI18n, getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { callClaude } from "@/lib/ai/claude";
import { generateGiftIdeas, generateSantaSummary } from "@/lib/ai/gifts";
import type { ActionState } from "@/lib/errors";
import { formatPriceRange } from "@/lib/format";
import { getMyExchange } from "@/lib/groups";
import { groupBudget, withAi, type AiResult } from "@/lib/gifts/ai-service";
import { loadGiftProfile, loadSwipes } from "@/lib/gifts/profile";
import { GIFT_CATEGORIES, type GiftCard, type SwipeVerdict } from "@/lib/gifts/types";
import { assertUuid, fail, refreshGroup } from "./action-utils";

/* ------------------------------------------------------------------ */
/* Swipes                                                              */
/* ------------------------------------------------------------------ */

const cardSchema = z.object({
  key: z.string().min(1).max(120),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(300),
  emoji: z.string().trim().max(16),
  category: z.enum(GIFT_CATEGORIES),
  priceMin: z.number().int().min(0).max(100_000_000),
  priceMax: z.number().int().min(0).max(100_000_000),
  source: z.enum(["bank", "ai"]),
});

const verdictSchema = z.enum(["like", "superlike", "dislike"]);

export async function recordSwipe(groupId: string, card: GiftCard, verdict: SwipeVerdict): Promise<ActionState> {
  assertUuid(groupId);
  const t = await getT();
  const parsedCard = cardSchema.safeParse(card);
  const parsedVerdict = verdictSchema.safeParse(verdict);
  if (!parsedCard.success || !parsedVerdict.success) return { error: t.errors.validation };
  const c = parsedCard.data;
  const { user, supabase } = await requireUser();

  // A card swiped again (after undo or a reset elsewhere) replaces the old verdict.
  const { error: deleteError } = await supabase
    .from("gift_swipes")
    .delete()
    .eq("group_id", groupId)
    .eq("user_id", user.id)
    .eq("card_key", c.key);
  if (deleteError) return fail(deleteError);

  const { error } = await supabase.from("gift_swipes").insert({
    group_id: groupId,
    user_id: user.id,
    card_key: c.key,
    source: c.source,
    title: c.title,
    description: c.description || null,
    emoji: c.emoji || null,
    category: c.category,
    price_min: Math.min(c.priceMin, c.priceMax),
    price_max: Math.max(c.priceMin, c.priceMax),
    verdict: parsedVerdict.data,
  });
  if (error) return fail(error);
  return { ok: true };
}

export async function undoSwipe(groupId: string, cardKey: string): Promise<ActionState> {
  assertUuid(groupId);
  if (typeof cardKey !== "string" || cardKey.length > 120) return { error: (await getT()).errors.validation };
  const { user, supabase } = await requireUser();
  const { error } = await supabase
    .from("gift_swipes")
    .delete()
    .eq("group_id", groupId)
    .eq("user_id", user.id)
    .eq("card_key", cardKey);
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}

export async function resetSwipes(groupId: string): Promise<ActionState> {
  assertUuid(groupId);
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("gift_swipes").delete().eq("group_id", groupId).eq("user_id", user.id);
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}

export async function addSwipeToWishlist(groupId: string, cardKey: string): Promise<ActionState> {
  assertUuid(groupId);
  const { t, locale } = await getI18n();
  if (typeof cardKey !== "string" || cardKey.length > 120) return { error: t.errors.validation };
  const { user, supabase } = await requireUser();

  const [{ data: swipe }, { data: group }, { data: items, error: itemsError }] = await Promise.all([
    supabase
      .from("gift_swipes")
      .select("title, description, price_min, price_max")
      .eq("group_id", groupId)
      .eq("user_id", user.id)
      .eq("card_key", cardKey)
      .maybeSingle(),
    supabase.from("groups").select("currency").eq("id", groupId).maybeSingle(),
    supabase.from("wishlist_items").select("title").eq("group_id", groupId).eq("user_id", user.id),
  ]);
  if (itemsError) return fail(itemsError);
  if (!swipe || !group) return { error: t.errors.validation };
  if (items?.some((i) => i.title.trim().toLowerCase() === swipe.title.trim().toLowerCase())) {
    return { ok: true, message: t.gifts.inWishlist };
  }
  if ((items?.length ?? 0) >= 30) return { error: t.errors.rate_limited };

  const price = formatPriceRange(swipe.price_min, swipe.price_max, group.currency, locale);
  const { error } = await supabase.from("wishlist_items").insert({
    group_id: groupId,
    user_id: user.id,
    position: items?.length ?? 0,
    title: swipe.title.slice(0, 200),
    comment: [swipe.description, price].filter(Boolean).join(" · ").slice(0, 1000),
  });
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true, message: t.gifts.addedToWishlist };
}

/* ------------------------------------------------------------------ */
/* AI                                                                  */
/* ------------------------------------------------------------------ */

/** A draft note for my Santa, written from my swipes. Not saved until I press save. */
export async function draftSummary(groupId: string): Promise<AiResult<string>> {
  assertUuid(groupId);
  const { t, locale } = await getI18n();
  const { user, supabase } = await requireUser();
  const group = await groupBudget(supabase, groupId);
  if (!group) return { ok: false, error: t.errors.validation };
  const swipes = await loadSwipes(supabase, groupId, user.id);
  if (swipes.filter((s) => s.verdict !== "dislike").length < 3) {
    return { ok: false, error: t.gifts.summaryNeedSwipes };
  }
  return withAi({ supabase, t, locale }, "summary", async () => {
    const profile = await loadGiftProfile(supabase, { groupId, userId: user.id, locale, ...group });
    return generateSantaSummary(callClaude, { ...profile, summary: null });
  });
}

export async function saveSummary(groupId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  assertUuid(groupId);
  const t = await getT();
  const parsed = z.string().trim().max(2000).safeParse(formData.get("summary") ?? "");
  if (!parsed.success) return { error: t.errors.validation };
  const { user, supabase } = await requireUser();
  const { error } = await supabase
    .from("wishlists")
    .update({ swipe_summary: parsed.data || null })
    .eq("group_id", groupId)
    .eq("user_id", user.id);
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true, message: t.common.saved };
}

/** Gift ideas for the person I am Santa of. Stored so I can come back to them; only I can read them. */
export async function suggestGiftIdeas(groupId: string): Promise<ActionState> {
  assertUuid(groupId);
  const { t, locale } = await getI18n();
  const { user, supabase } = await requireUser();
  const [exchange, group] = await Promise.all([getMyExchange(groupId), groupBudget(supabase, groupId)]);
  const receiverId = exchange.as_santa?.receiver_id;
  if (!receiverId || !group) return { error: t.errors.no_assignment };

  const result = await withAi({ supabase, t, locale }, "gift_ideas", async () => {
    const profile = await loadGiftProfile(supabase, { groupId, userId: receiverId, locale, ...group });
    return generateGiftIdeas(callClaude, profile);
  });
  if (!result.ok) return { error: result.error };

  const { error } = await supabase
    .from("gift_idea_runs")
    .insert({ group_id: groupId, giver_id: user.id, receiver_id: receiverId, ideas: result.data });
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}
