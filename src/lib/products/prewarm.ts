import "server-only";
import { GIFT_BANK } from "@/lib/gifts/bank";
import { createAdminClient } from "@/lib/supabase/admin";
import { apifyConfig, createApifyClient } from "./apify";
import { ERROR_RETRY_MS, FRESH_MS, RUN_STALE_MS, normalizeQuery, searchProducts } from "./search";
import { supabaseProductStore } from "./store";
import type { ProductMarketplace } from "./types";

/** Search queries for the curated swipe cards (experiences are not products). */
export function bankQueries(): string[] {
  const titles = GIFT_BANK.filter((c) => c.category !== "experience").map((c) => normalizeQuery(c.ru.title));
  return [...new Set(titles)].filter(Boolean);
}

export type PrewarmReport = { total: number; ready: number; running: number; waiting: number; failed: number; started: number };

/**
 * One step of filling the cache for the swipe-card bank: checks on runs in
 * progress and starts at most `maxStarts` new queries (each = one run per
 * marketplace). Call it again until `waiting` and `running` are 0; small
 * steps keep the number of parallel Apify runs inside the account's memory.
 */
export async function prewarmStep(opts: {
  queries: string[];
  marketplaces: ProductMarketplace[];
  maxStarts: number;
}): Promise<PrewarmReport> {
  const config = apifyConfig();
  if (!config) throw new Error("APIFY_TOKEN is not set");
  const admin = createAdminClient();
  const deps = { store: supabaseProductStore(admin), apify: createApifyClient(config), perQuery: config.perQuery };
  const queries = [...new Set(opts.queries.map(normalizeQuery).filter(Boolean))];

  const { data, error } = await admin
    .from("product_queries")
    .select("query, marketplace, status, started_at, finished_at")
    .in("query", queries)
    .in("marketplace", opts.marketplaces);
  if (error) throw error;
  const now = Date.now();
  const ageOf = (iso: string | null) => (iso ? now - new Date(iso).getTime() : Infinity);
  const stateOf = (q: string) => {
    const rows = (data ?? []).filter((r) => r.query === q);
    if (rows.length < opts.marketplaces.length) return "waiting";
    if (rows.some((r) => r.status === "running" && ageOf(r.started_at) < RUN_STALE_MS)) return "running";
    if (rows.every((r) => r.status === "ok" && ageOf(r.finished_at) < FRESH_MS)) return "ready";
    if (rows.some((r) => r.status === "error" && ageOf(r.finished_at) < ERROR_RETRY_MS)) return "failed";
    return "waiting";
  };

  const report: PrewarmReport = { total: queries.length, ready: 0, running: 0, waiting: 0, failed: 0, started: 0 };
  let startsLeft = opts.maxStarts;
  for (const q of queries) {
    const state = stateOf(q);
    if (state === "ready" || state === "failed") {
      report[state] += 1;
      continue;
    }
    if (state === "waiting" && startsLeft <= 0) {
      report.waiting += 1;
      continue;
    }
    const outcome = await searchProducts(deps, {
      query: q,
      marketplaces: opts.marketplaces,
      takeSlot: async () => {
        if (startsLeft <= 0) return false;
        startsLeft -= 1;
        report.started += 1;
        return true;
      },
    });
    const states = Object.values(outcome.marketplaces);
    if (outcome.pending) report.running += 1;
    else if (states.includes("error")) report.failed += 1;
    else if (states.includes("limited")) report.waiting += 1;
    else report.ready += 1;
  }
  return report;
}
