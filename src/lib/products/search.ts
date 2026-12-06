/**
 * Search query → real products, through a shared cache.
 *
 * Every (query, marketplace) pair lives in product_queries:
 *   ok       fresh result: product keys, served from the catalog for free
 *   running  an Apify run is in progress; each poll checks it, the first poll
 *            that sees it finished stores the products
 *   error    the last run failed; retried after a short pause
 * A new run costs money, so it needs a slot (take_ai_slot('product_search'))
 * and claim_product_query() makes sure two people searching the same thing
 * start one run, not two. Old results stay visible while they are refreshed.
 *
 * When no live search can run for a query (no Apify token, hourly limit hit,
 * the run failed) and nothing is cached for it, the strip is filled from the
 * catalog instead: products already stored for other queries whose titles
 * share the query's words (state "catalog").
 */
import type { ApifyClient } from "./apify";
import { normalizeRows } from "./normalize";
import type { MarketProduct, MarketplaceState, ProductMarketplace } from "./types";

export const FRESH_MS = 24 * 3600_000;
export const ERROR_RETRY_MS = 2 * 60_000;
/** Same as claim_product_query()'s default: after this a running claim may be taken over. */
export const RUN_STALE_MS = 5 * 60_000;

export type QueryRow = {
  query: string;
  marketplace: ProductMarketplace;
  status: "running" | "ok" | "error";
  runId: string | null;
  productKeys: string[];
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
};

export type ProductStore = {
  getQueries(query: string, marketplaces: ProductMarketplace[]): Promise<QueryRow[]>;
  /** Atomically marks the pair as running; false if someone else's run is in progress. */
  claim(query: string, marketplace: ProductMarketplace): Promise<boolean>;
  setRun(query: string, marketplace: ProductMarketplace, runId: string): Promise<void>;
  finish(
    query: string,
    marketplace: ProductMarketplace,
    result: { ok: true; keys: string[] } | { ok: false; error: string },
  ): Promise<void>;
  upsertProducts(products: MarketProduct[]): Promise<void>;
  getProducts(keys: string[]): Promise<MarketProduct[]>;
  /** Catalog products whose title contains any of the stems (a rough prefilter; rankCatalog orders them). */
  findByStems(stems: string[], marketplaces: ProductMarketplace[]): Promise<MarketProduct[]>;
};

export type SearchDeps = {
  store: ProductStore;
  /** null when APIFY_TOKEN is not set: only cached results are served. */
  apify: ApifyClient | null;
  perQuery: number;
  now?: () => number;
};

export type SearchOutcome = {
  query: string;
  pending: boolean;
  marketplaces: Partial<Record<ProductMarketplace, MarketplaceState>>;
  products: MarketProduct[];
};

/** "  Беспроводные  НАУШНИКИ!" → "беспроводные наушники": one cache entry per meaning, not per spelling. */
export function normalizeQuery(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^\p{L}\p{N}\s-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120)
    .trim();
}

/** Words that say nothing about what the thing is: matching only them is not a match. */
const FILLER = new Set(
  "набор наборы подарок подарочный подарочная подарочное подарки комплект для и в во с со на из по от к у шт мини большой большая маленький новый новогодний".split(" "),
);

/**
 * "Ароматические свечи для дома" → ["ароматическ", "свеч", "дома"]: the
 * meaningful words with their Russian endings cut, so "свечу" finds "свеча".
 */
export function catalogStems(query: string): string[] {
  const words = normalizeQuery(query)
    .split(" ")
    .filter((w) => w.length >= 3 && !FILLER.has(w));
  const stems = words.map((w) => (w.length >= 6 ? w.slice(0, -2) : w.length === 5 ? w.slice(0, -1) : w));
  return [...new Set(stems)].slice(0, 6);
}

/**
 * Catalog products whose title words start with at least half of the query's
 * stems ("свеч" finds "свеча", not "подсвечник" or "свечеобразный"), best
 * matches and most-reviewed first.
 */
export function rankCatalog(query: string, products: MarketProduct[], limit: number): MarketProduct[] {
  const stems = catalogStems(query);
  if (!stems.length) return [];
  const need = Math.ceil(stems.length / 2);
  const seen = new Set<string>();
  return products
    .filter((p) => !seen.has(p.key) && seen.add(p.key))
    .map((p) => {
      const words = normalizeQuery(p.title).split(" ");
      return { p, hits: stems.filter((s) => words.some((w) => stemMatches(s, w))).length };
    })
    .filter((m) => m.hits >= need)
    .sort((a, b) => b.hits - a.hits || (b.p.reviews ?? 0) - (a.p.reviews ?? 0))
    .slice(0, limit)
    .map((m) => m.p);
}

/** "свеч" fits "свечи" and "свечей", but "кофе" does not fit "кофемашина": a word, not a compound. */
function stemMatches(stem: string, word: string): boolean {
  return word.startsWith(stem) && word.length <= stem.length + (stem.length <= 3 ? 1 : 4);
}

const NO_LIVE_RESULT: ReadonlySet<MarketplaceState | undefined> = new Set(["disabled", "limited", "error"]);

const age = (now: number, iso: string | null) => (iso ? now - new Date(iso).getTime() : Infinity);

/** wb[0], ozon[0], wb[1], ozon[1]…: both shops show up in the first cards. */
export function interleave<T>(lists: T[][]): T[] {
  const out: T[] = [];
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < longest; i++) for (const list of lists) if (i < list.length) out.push(list[i]);
  return out;
}

const short = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 300);

export async function searchProducts(
  deps: SearchDeps,
  opts: { query: string; marketplaces: ProductMarketplace[]; takeSlot: () => Promise<boolean> },
): Promise<SearchOutcome> {
  const now = deps.now ?? Date.now;
  const query = normalizeQuery(opts.query);
  const empty: SearchOutcome = { query, pending: false, marketplaces: {}, products: [] };
  if (!query || opts.marketplaces.length === 0) return empty;

  const rows = new Map((await deps.store.getQueries(query, opts.marketplaces)).map((r) => [r.marketplace, r]));
  const states: Partial<Record<ProductMarketplace, MarketplaceState>> = {};
  const keys: Partial<Record<ProductMarketplace, string[]>> = {};
  const toStart: ProductMarketplace[] = [];

  for (const mp of opts.marketplaces) {
    const row = rows.get(mp);
    if (row?.productKeys.length) keys[mp] = row.productKeys;

    if (row?.status === "ok" && age(now(), row.finishedAt) < FRESH_MS) {
      states[mp] = "ok";
    } else if (row?.status === "running" && age(now(), row.startedAt) < RUN_STALE_MS) {
      states[mp] = row.runId && deps.apify ? await pollRun(deps, row, keys) : "running";
    } else if (row?.status === "error" && age(now(), row.finishedAt) < ERROR_RETRY_MS) {
      states[mp] = "error";
    } else {
      toStart.push(mp);
    }
  }

  if (toStart.length) {
    if (!deps.apify) {
      for (const mp of toStart) states[mp] = keys[mp] ? "ok" : "disabled";
    } else if (!(await opts.takeSlot())) {
      for (const mp of toStart) states[mp] = keys[mp] ? "ok" : "limited";
    } else {
      await Promise.all(toStart.map(async (mp) => (states[mp] = await startRun(deps, query, mp))));
    }
  }

  const fallback = opts.marketplaces.filter((mp) => !keys[mp]?.length && NO_LIVE_RESULT.has(states[mp]));
  if (fallback.length) {
    try {
      const matches = rankCatalog(query, await deps.store.findByStems(catalogStems(query), fallback), deps.perQuery * fallback.length);
      for (const mp of fallback) {
        const found = matches.filter((p) => p.marketplace === mp).slice(0, deps.perQuery);
        if (found.length) {
          keys[mp] = found.map((p) => p.key);
          states[mp] = "catalog";
        }
      }
    } catch (e) {
      console.error("[products] catalog", query, e); // the strip just stays empty
    }
  }

  const ordered = opts.marketplaces.map((mp) => keys[mp] ?? []);
  const found = new Map((await deps.store.getProducts(ordered.flat())).map((p) => [p.key, p]));
  const products = interleave(ordered.map((list) => list.flatMap((k) => found.get(k) ?? [])));
  const pending = Object.values(states).includes("running");
  return { query, pending, marketplaces: states, products };
}

async function startRun(deps: SearchDeps, query: string, mp: ProductMarketplace): Promise<MarketplaceState> {
  if (!(await deps.store.claim(query, mp))) return "running"; // someone else's run is on it
  try {
    const runId = await deps.apify!.startRun(mp, query);
    await deps.store.setRun(query, mp, runId);
    return "running";
  } catch (e) {
    console.error("[products] start", mp, query, e);
    await deps.store.finish(query, mp, { ok: false, error: short(e) });
    return "error";
  }
}

async function pollRun(
  deps: SearchDeps,
  row: QueryRow,
  keys: Partial<Record<ProductMarketplace, string[]>>,
): Promise<MarketplaceState> {
  const mp = row.marketplace;
  try {
    const run = await deps.apify!.getRun(row.runId!);
    if (run.status === "running") return "running";
    if (run.status === "succeeded" && run.datasetId) {
      const items = await deps.apify!.getItems(run.datasetId, deps.perQuery * 2);
      const products = normalizeRows(mp, items).slice(0, deps.perQuery);
      if (products.length) {
        await deps.store.upsertProducts(products);
        const found = products.map((p) => p.key);
        await deps.store.finish(row.query, mp, { ok: true, keys: found });
        keys[mp] = found;
        return "ok";
      }
      await deps.store.finish(row.query, mp, { ok: false, error: "no products" });
      return "error";
    }
    await deps.store.finish(row.query, mp, { ok: false, error: run.message ?? "run failed" });
    return "error";
  } catch (e) {
    // a network hiccup while polling: keep waiting, the next poll tries again
    console.error("[products] poll", mp, row.query, e);
    return "running";
  }
}
