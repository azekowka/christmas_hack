import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Locale } from "@/i18n";
import type { Dictionary } from "@/i18n/ru";
import { AiError, callClaude, isAiEnabled } from "@/lib/ai/claude";
import { generateSwipeCards } from "@/lib/ai/gifts";
import { takeAiSlot, type AiKind } from "@/lib/ai/rate-limit";
import type { Database } from "@/lib/database.types";
import { formatPriceRange } from "@/lib/format";
import { loadGiftProfile } from "./profile";
import type { GiftCard } from "./types";

export type AiResult<T> = { ok: true; data: T } | { ok: false; error: string };

type Ctx = { supabase: SupabaseClient<Database>; t: Dictionary; locale: Locale };

/** Every AI call goes through here: key present, a slot under the limits, errors in the user's language. */
export async function withAi<T>(ctx: Ctx, kind: AiKind, run: () => Promise<T>): Promise<AiResult<T>> {
  const { t } = ctx;
  if (!isAiEnabled()) return { ok: false, error: t.gifts.aiErrors.ai_disabled };
  try {
    if (!(await takeAiSlot(ctx.supabase, kind))) return { ok: false, error: t.gifts.aiErrors.rate_limited };
    return { ok: true, data: await run() };
  } catch (error) {
    if (!(error instanceof AiError)) console.error("[ai]", kind, error);
    return { ok: false, error: t.gifts.aiErrors[error instanceof AiError ? error.code : "ai_failed"] };
  }
}

/** Budget and currency of a group the user can see (RLS), or null. */
export async function groupBudget(supabase: SupabaseClient<Database>, groupId: string) {
  const { data, error } = await supabase.from("groups").select("budget, currency").eq("id", groupId).maybeSingle();
  if (error) throw error;
  return data;
}

/** Fresh AI cards for the user's own deck, tuned to their swipes so far, priced for display. */
export async function aiCardsFor(
  ctx: Ctx & { groupId: string; userId: string },
  queuedTitles: string[],
): Promise<AiResult<GiftCard[]>> {
  const group = await groupBudget(ctx.supabase, ctx.groupId);
  if (!group) return { ok: false, error: ctx.t.errors.validation };
  return withAi(ctx, "swipe_cards", async () => {
    const profile = await loadGiftProfile(ctx.supabase, {
      groupId: ctx.groupId,
      userId: ctx.userId,
      locale: ctx.locale,
      ...group,
    });
    const seenTitles = [...(profile.swipes ?? []).map((s) => s.title), ...queuedTitles];
    const cards = await generateSwipeCards(callClaude, profile, { count: 8, seenTitles });
    return cards.map((c) => ({
      ...c,
      priceLabel: formatPriceRange(c.priceMin, c.priceMax, group.currency, ctx.locale),
    }));
  });
}
