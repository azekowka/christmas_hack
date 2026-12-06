import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { takeAiSlot } from "@/lib/ai/rate-limit";
import type { Database } from "@/lib/database.types";
import { createAdminClient } from "@/lib/supabase/admin";
import { apifyConfig, createApifyClient } from "./apify";
import { searchProducts } from "./search";
import { supabaseProductStore } from "./store";
import type { ProductMarketplace, ProductSearchResult } from "./types";
import { budgetFirst, toProductView } from "./view";

/** True when new searches can run; without a token only cached products are shown. */
export const productSearchEnabled = () => apifyConfig() !== null;

/**
 * Products for a query, priced for a group the user belongs to. The group is
 * read with the user's own client, so RLS refuses strangers before any
 * search (or spending) happens.
 */
export async function findProductsForGroup(
  supabase: SupabaseClient<Database>,
  opts: { groupId: string; query: string; marketplaces: ProductMarketplace[]; budget?: number | null },
): Promise<ProductSearchResult | null> {
  const { data: group, error } = await supabase
    .from("groups")
    .select("budget, currency")
    .eq("id", opts.groupId)
    .maybeSingle();
  if (error) throw error;
  if (!group) return null;

  const config = apifyConfig();
  const outcome = await searchProducts(
    {
      store: supabaseProductStore(createAdminClient()),
      apify: config ? createApifyClient(config) : null,
      perQuery: config?.perQuery ?? 12,
    },
    { query: opts.query, marketplaces: opts.marketplaces, takeSlot: () => takeAiSlot(supabase, "product_search") },
  );
  const budget = opts.budget ?? group.budget;
  return {
    query: outcome.query,
    pending: outcome.pending,
    marketplaces: outcome.marketplaces,
    products: budgetFirst(outcome.products.map((p) => toProductView(p, { currency: group.currency, budget }))),
  };
}
