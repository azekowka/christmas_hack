import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { ProductStore, QueryRow } from "./search";
import { isProductMarketplace, type MarketProduct } from "./types";

type Admin = SupabaseClient<Database>;
type ProductRow = Database["public"]["Tables"]["marketplace_products"]["Row"];

export function fromProductRow(r: ProductRow): MarketProduct | null {
  if (!isProductMarketplace(r.marketplace)) return null;
  return {
    key: r.key,
    marketplace: r.marketplace,
    externalId: r.external_id,
    title: r.title,
    brand: r.brand,
    price: r.price,
    oldPrice: r.old_price,
    currency: r.currency === "KZT" ? "KZT" : "RUB",
    rating: r.rating === null ? null : Number(r.rating),
    reviews: r.reviews,
    imageUrl: r.image_url,
    url: r.url,
  };
}

const PRODUCT_COLUMNS =
  "key, marketplace, external_id, title, brand, price, old_price, currency, rating, reviews, image_url, url, updated_at";

/**
 * The cache and catalog through the service role: product_queries is not
 * visible to users at all, and catalog writes are server-only.
 */
export function supabaseProductStore(admin: Admin): ProductStore {
  return {
    async getQueries(query, marketplaces) {
      const { data, error } = await admin
        .from("product_queries")
        .select("query, marketplace, status, run_id, product_keys, error, started_at, finished_at")
        .eq("query", query)
        .in("marketplace", marketplaces);
      if (error) throw error;
      return (data ?? []).flatMap((r): QueryRow[] =>
        isProductMarketplace(r.marketplace) && (r.status === "running" || r.status === "ok" || r.status === "error")
          ? [
              {
                query: r.query,
                marketplace: r.marketplace,
                status: r.status,
                runId: r.run_id,
                productKeys: r.product_keys ?? [],
                error: r.error,
                startedAt: r.started_at,
                finishedAt: r.finished_at,
              },
            ]
          : [],
      );
    },

    async claim(query, marketplace) {
      const { data, error } = await admin.rpc("claim_product_query", { p_query: query, p_marketplace: marketplace });
      if (error) throw error;
      return data === true;
    },

    async setRun(query, marketplace, runId) {
      const { error } = await admin
        .from("product_queries")
        .update({ run_id: runId })
        .eq("query", query)
        .eq("marketplace", marketplace);
      if (error) throw error;
    },

    async finish(query, marketplace, result) {
      const { error } = await admin
        .from("product_queries")
        .update(
          result.ok
            ? { status: "ok", product_keys: result.keys.slice(0, 60), error: null, finished_at: new Date().toISOString() }
            : { status: "error", error: result.error.slice(0, 300), finished_at: new Date().toISOString() },
        )
        .eq("query", query)
        .eq("marketplace", marketplace);
      if (error) throw error;
    },

    async upsertProducts(products) {
      if (!products.length) return;
      const rows = products.map((p) => ({
        key: p.key,
        marketplace: p.marketplace,
        external_id: p.externalId,
        title: p.title,
        brand: p.brand,
        price: p.price,
        old_price: p.oldPrice,
        currency: p.currency,
        rating: p.rating,
        reviews: p.reviews,
        image_url: p.imageUrl,
        url: p.url,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await admin.from("marketplace_products").upsert(rows, { onConflict: "key" });
      if (error) throw error;
    },

    async getProducts(keys) {
      if (!keys.length) return [];
      const { data, error } = await admin.from("marketplace_products").select(PRODUCT_COLUMNS).in("key", keys);
      if (error) throw error;
      return (data ?? []).flatMap((r) => fromProductRow(r) ?? []);
    },
    async findByStems(stems, marketplaces) {
      // stems come from catalogStems(): letters, digits and "-" only, safe inside an or() filter
      const safe = stems.filter((s) => /^[\p{L}\p{N}-]+$/u.test(s));
      if (!safe.length || !marketplaces.length) return [];
      const { data, error } = await admin
        .from("marketplace_products")
        .select(PRODUCT_COLUMNS)
        .in("marketplace", marketplaces)
        .or(safe.map((s) => `title.ilike.%${s}%`).join(","))
        .order("reviews", { ascending: false, nullsFirst: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []).flatMap((r) => fromProductRow(r) ?? []);
    },
  };
}
