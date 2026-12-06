import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

export type AiKind = "swipe_cards" | "summary" | "gift_ideas" | "product_picks" | "product_search";

/**
 * Takes one AI call slot for the signed-in user, or returns false when a
 * limit is reached. Limits (per user per hour, whole app per day) and the
 * lock live in the database function `take_ai_slot`, so parallel requests
 * cannot slip past them.
 */
export async function takeAiSlot(supabase: SupabaseClient<Database>, kind: AiKind): Promise<boolean> {
  const { data, error } = await supabase.rpc("take_ai_slot", { p_kind: kind });
  if (error) throw error;
  return data === true;
}
