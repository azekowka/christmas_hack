import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Locale } from "@/i18n";
import { countryFor, type GiftProfile } from "@/lib/ai/gifts";
import type { Database } from "@/lib/database.types";
import type { GiftCategory, SwipeVerdict } from "./types";

export type SwipeRow = {
  card_key: string;
  source: "bank" | "ai";
  title: string;
  description: string | null;
  emoji: string | null;
  category: GiftCategory;
  price_min: number;
  price_max: number;
  verdict: SwipeVerdict;
  created_at: string;
};

export const SWIPE_COLUMNS =
  "card_key, source, title, description, emoji, category, price_min, price_max, verdict, created_at";

/** Swipes of one member, oldest first. RLS: the member themself or their Santa. */
export async function loadSwipes(
  supabase: SupabaseClient<Database>,
  groupId: string,
  userId: string,
): Promise<SwipeRow[]> {
  const { data, error } = await supabase
    .from("gift_swipes")
    .select(SWIPE_COLUMNS)
    .eq("group_id", groupId)
    .eq("user_id", userId)
    .order("created_at");
  if (error) throw error;
  return (data ?? []) as SwipeRow[];
}

/** Everything the AI may know about a member's taste (their wishlist, info and swipes). */
export async function loadGiftProfile(
  supabase: SupabaseClient<Database>,
  opts: { groupId: string; userId: string; budget: number; currency: string; locale: Locale },
): Promise<GiftProfile> {
  const [{ data: items }, { data: info }, swipes] = await Promise.all([
    supabase
      .from("wishlist_items")
      .select("title, comment")
      .eq("group_id", opts.groupId)
      .eq("user_id", opts.userId)
      .order("position")
      .limit(30),
    supabase
      .from("wishlists")
      .select("interests, sizes, dont_gift, swipe_summary")
      .eq("group_id", opts.groupId)
      .eq("user_id", opts.userId)
      .maybeSingle(),
    loadSwipes(supabase, opts.groupId, opts.userId),
  ]);
  return {
    locale: opts.locale,
    budget: opts.budget,
    currency: opts.currency,
    country: countryFor(opts.currency),
    interests: info?.interests,
    sizes: info?.sizes,
    dontGift: info?.dont_gift,
    summary: info?.swipe_summary,
    wishlist: (items ?? []).map((i) => (i.comment ? `${i.title} — ${i.comment}` : i.title)),
    swipes: swipes.slice(-80).map((s) => ({
      title: s.title,
      category: s.category,
      verdict: s.verdict,
      priceMin: s.price_min,
      priceMax: s.price_max,
    })),
  };
}
