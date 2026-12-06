import { describe, expect, it, vi } from "vitest";
import type { ApifyClient, RunInfo } from "./apify";
import {
  ERROR_RETRY_MS,
  FRESH_MS,
  catalogStems,
  interleave,
  normalizeQuery,
  rankCatalog,
  searchProducts,
  type ProductStore,
  type QueryRow,
} from "./search";
import type { MarketProduct, ProductMarketplace } from "./types";

/** In-memory stand-in for product_queries + marketplace_products, with the claim rule of the SQL function. */
function memoryStore(now: () => number) {
  const queries = new Map<string, QueryRow>();
  const products = new Map<string, MarketProduct>();
  const id = (q: string, mp: string) => `${q}|${mp}`;
  const store: ProductStore = {
    async getQueries(q, mps) {
      return mps.flatMap((mp) => queries.get(id(q, mp)) ?? []);
    },
    async claim(q, mp) {
      const row = queries.get(id(q, mp));
      if (row && row.status === "running" && now() - new Date(row.startedAt).getTime() < 5 * 60_000) return false;
      queries.set(id(q, mp), {
        query: q,
        marketplace: mp,
        status: "running",
        runId: null,
        productKeys: row?.productKeys ?? [],
        error: null,
        startedAt: new Date(now()).toISOString(),
        finishedAt: null,
      });
      return true;
    },
    async setRun(q, mp, runId) {
      queries.get(id(q, mp))!.runId = runId;
    },
    async finish(q, mp, result) {
      const row = queries.get(id(q, mp))!;
      row.finishedAt = new Date(now()).toISOString();
      if (result.ok) Object.assign(row, { status: "ok", productKeys: result.keys, error: null });
      else Object.assign(row, { status: "error", error: result.error });
    },
    async upsertProducts(list) {
      for (const p of list) products.set(p.key, p);
    },
    async getProducts(keys) {
      return keys.flatMap((k) => products.get(k) ?? []);
    },
    async findByStems(stems, mps) {
      return [...products.values()].filter(
        (p) => mps.includes(p.marketplace) && stems.some((s) => p.title.toLowerCase().replace(/ё/g, "е").includes(s)),
      );
    },
  };
  return { store, queries, products };
}

function fakeApify() {
  const runs = new Map<string, { mp: ProductMarketplace; query: string; info: RunInfo }>();
  let n = 0;
  const client: ApifyClient = {
    startRun: vi.fn(async (mp: ProductMarketplace, query: string) => {
      const runId = `run${++n}${mp}`;
      runs.set(runId, { mp, query, info: { status: "running", datasetId: null, message: null } });
      return runId;
    }),
    getRun: vi.fn(async (runId: string) => runs.get(runId)!.info),
    getItems: vi.fn(async (datasetId: string) => {
      const run = [...runs.values()].find((r) => r.info.datasetId === datasetId)!;
      return run.mp === "wb"
        ? [{ id: 111111, name: `WB ${run.query}`, price: { value: 1000, currency: "RUB" } }, { id: 222222, name: `WB2 ${run.query}` }]
        : [{ sku: "333333", title: `Ozon ${run.query}`, price: 2000, currency: "RUB", url: "https://www.ozon.ru/product/x-333333/" }];
    }),
  };
  const finish = (status: RunInfo["status"] = "succeeded") => {
    for (const [runId, run] of runs) run.info = { status, datasetId: status === "succeeded" ? `ds${runId}` : null, message: status === "failed" ? "FAILED" : null };
  };
  return { client, finish };
}

function setup() {
  let clock = Date.parse("2026-12-20T10:00:00Z");
  const now = () => clock;
  const { store, queries, products } = memoryStore(now);
  const apify = fakeApify();
  const takeSlot = vi.fn(async () => true);
  const run = (query = "Термокружка", marketplaces: ProductMarketplace[] = ["wb", "ozon"]) =>
    searchProducts({ store, apify: apify.client, perQuery: 12, now }, { query, marketplaces, takeSlot });
  return { run, apify, takeSlot, queries, products, store, tick: (ms: number) => (clock += ms) };
}

describe("searchProducts", () => {
  it("starts one run per marketplace, then serves the products once the runs finish", async () => {
    const s = setup();
    const first = await s.run();
    expect(first).toMatchObject({ query: "термокружка", pending: true, marketplaces: { wb: "running", ozon: "running" }, products: [] });
    expect(s.apify.client.startRun).toHaveBeenCalledTimes(2);
    expect(s.takeSlot).toHaveBeenCalledTimes(1);

    // still running: no second start, no second slot
    const second = await s.run();
    expect(second.pending).toBe(true);
    expect(s.apify.client.startRun).toHaveBeenCalledTimes(2);
    expect(s.takeSlot).toHaveBeenCalledTimes(1);

    s.apify.finish();
    const done = await s.run();
    expect(done.pending).toBe(false);
    expect(done.marketplaces).toEqual({ wb: "ok", ozon: "ok" });
    // shops interleaved
    expect(done.products.map((p) => p.key)).toEqual(["wb:111111", "ozon:333333", "wb:222222"]);
  });

  it("serves fresh results from the cache without Apify or a slot", async () => {
    const s = setup();
    await s.run();
    s.apify.finish();
    await s.run();
    s.tick(FRESH_MS - 60_000);
    const cached = await s.run("  ТЕРМОКРУЖКА!! ");
    expect(cached.products).toHaveLength(3);
    expect(s.apify.client.startRun).toHaveBeenCalledTimes(2);
    expect(s.takeSlot).toHaveBeenCalledTimes(1);
  });

  it("refreshes a stale result but keeps showing the old products meanwhile", async () => {
    const s = setup();
    await s.run();
    s.apify.finish();
    await s.run();
    s.tick(FRESH_MS + 1);
    const refreshing = await s.run();
    expect(refreshing.pending).toBe(true);
    expect(refreshing.products).toHaveLength(3);
    expect(s.apify.client.startRun).toHaveBeenCalledTimes(4);
  });

  it("does not start anything when the user is out of slots", async () => {
    const s = setup();
    s.takeSlot.mockResolvedValueOnce(false);
    const res = await s.run();
    expect(res).toMatchObject({ pending: false, marketplaces: { wb: "limited", ozon: "limited" }, products: [] });
    expect(s.apify.client.startRun).not.toHaveBeenCalled();
  });

  it("records a failed run and retries only after a pause", async () => {
    const s = setup();
    await s.run();
    s.apify.finish("failed");
    expect((await s.run()).marketplaces).toEqual({ wb: "error", ozon: "error" });
    expect((await s.run()).marketplaces).toEqual({ wb: "error", ozon: "error" });
    expect(s.apify.client.startRun).toHaveBeenCalledTimes(2);
    s.tick(ERROR_RETRY_MS + 1);
    await s.run();
    expect(s.apify.client.startRun).toHaveBeenCalledTimes(4);
  });

  it("turns a failure to start into an error state instead of throwing", async () => {
    const s = setup();
    vi.mocked(s.apify.client.startRun).mockRejectedValueOnce(new Error("apify 402: not enough credit"));
    const res = await s.run("кружка", ["wb"]);
    expect(res.marketplaces).toEqual({ wb: "error" });
    expect(s.queries.get("кружка|wb")?.error).toContain("402");
  });

  it("without a token serves only what is cached", async () => {
    const s = setup();
    const res = await searchProducts(
      { store: s.store, apify: null, perQuery: 12 },
      { query: "кружка", marketplaces: ["wb", "ozon"], takeSlot: s.takeSlot },
    );
    expect(res.marketplaces).toEqual({ wb: "disabled", ozon: "disabled" });
    expect(s.takeSlot).not.toHaveBeenCalled();
  });

  it("fills the strip from the catalog when no live search can run", async () => {
    const s = setup();
    const p = (id: string, title: string, reviews: number): MarketProduct => ({
      key: `wb:${id}`, marketplace: "wb", externalId: id, title, brand: null, price: 3000, oldPrice: null,
      currency: "KZT", rating: 4.8, reviews, imageUrl: null, url: `https://global.wildberries.ru/catalog/${id}/detail.aspx`,
    });
    await s.store.upsertProducts([
      p("1001", "Свечи ароматические для дома, набор", 50),
      p("1002", "Ароматическая свеча в банке Яблоко и корица", 900),
      p("1003", "Подсвечник латунный", 10),
      p("1004", "Набор кремов для рук", 5000),
    ]);
    const res = await searchProducts(
      { store: s.store, apify: null, perQuery: 12 },
      { query: "Ароматическую свечу", marketplaces: ["wb", "ozon"], takeSlot: s.takeSlot },
    );
    expect(res.marketplaces).toEqual({ wb: "catalog", ozon: "disabled" });
    expect(res.products.map((x) => x.key)).toEqual(["wb:1002", "wb:1001"]);
    expect(s.queries.size).toBe(0); // nothing is cached under the new query
  });

  it("prefers a real result over the catalog, and the catalog over an empty limited strip", async () => {
    const s = setup();
    s.takeSlot.mockResolvedValue(false);
    await s.store.upsertProducts([
      { key: "ozon:77", marketplace: "ozon", externalId: "77", title: "Термокружка стальная 450 мл", brand: null, price: 1500,
        oldPrice: null, currency: "RUB", rating: null, reviews: 3, imageUrl: null, url: "https://www.ozon.ru/product/77/" },
    ]);
    const res = await s.run("термокружки");
    expect(res.marketplaces).toEqual({ wb: "limited", ozon: "catalog" });
    expect(res.products.map((x) => x.key)).toEqual(["ozon:77"]);
  });

  it("ignores empty queries", async () => {
    const s = setup();
    expect((await s.run("  !!! ")).products).toEqual([]);
    expect(s.takeSlot).not.toHaveBeenCalled();
  });
});

describe("normalizeQuery and interleave", () => {
  it("folds case, ё and punctuation", () => {
    expect(normalizeQuery("  Ёлочные   ИГРУШКИ, стекло! ")).toBe("елочные игрушки стекло");
    expect(normalizeQuery("x".repeat(300))).toHaveLength(120);
  });

  it("cuts endings and filler words for the catalog match", () => {
    expect(catalogStems("Набор ароматических свечей для дома")).toEqual(["ароматическ", "свеч", "дома"]);
    expect(catalogStems("Плед")).toEqual(["плед"]);
    expect(catalogStems("подарочный набор")).toEqual([]);
  });

  it("needs half of the stems to match", () => {
    const mk = (key: string, title: string) =>
      ({ key, marketplace: "wb", externalId: key, title, brand: null, price: 1, oldPrice: null, currency: "KZT",
        rating: null, reviews: null, imageUrl: null, url: "https://global.wildberries.ru/catalog/1/detail.aspx" }) as MarketProduct;
    const list = [mk("a", "Кофе в зернах Эфиопия"), mk("b", "Чай зеленый"), mk("c", "Спешелти кофе Кения"), mk("d", "Кофемашина рожковая")];
    expect(rankCatalog("спешелти кофе набор", list, 10).map((x) => x.key)).toEqual(["c", "a"]);
    expect(rankCatalog("набор", list, 10)).toEqual([]);
  });

  it("alternates lists of different length", () => {
    expect(interleave<number | string>([[1, 2, 3], ["a"]])).toEqual([1, "a", 2, 3]);
  });
});
