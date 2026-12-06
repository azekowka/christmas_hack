/**
 * Apify actors as the search backend for Wildberries and Ozon. Their own
 * search is behind an anti-bot wall, so the actors do the fetching and we
 * read a dataset. Runs are asynchronous: start one, then poll its status, so
 * no request of ours has to stay open for the minute a run can take.
 *
 * API: https://docs.apify.com/api/v2 (runs, actor-runs, datasets).
 */
import type { ProductMarketplace } from "./types";

const API = "https://api.apify.com/v2";

export type ApifyConfig = {
  token: string;
  actors: Record<ProductMarketplace, string>;
  /** Products to fetch per marketplace and query. */
  perQuery: number;
};

export function apifyConfig(env: Record<string, string | undefined> = process.env): ApifyConfig | null {
  const token = env.APIFY_TOKEN?.trim();
  if (!token) return null;
  const perQuery = Number(env.PRODUCTS_PER_QUERY);
  return {
    token,
    actors: {
      wb: (env.APIFY_WB_ACTOR || "zinin~wildberries-scraper").replace("/", "~"),
      ozon: (env.APIFY_OZON_ACTOR || "dami_studio~ozon-products-scraper").replace("/", "~"),
    },
    perQuery: Number.isInteger(perQuery) && perQuery > 0 && perQuery <= 40 ? perQuery : 12,
  };
}

/** Input of the default actors; another actor needs its own shape here. */
export function actorInput(marketplace: ProductMarketplace, query: string, n: number) {
  return marketplace === "wb"
    ? { searchQueries: [query], maxItemsPerQuery: n }
    : { searchQueries: [query], maxItems: n };
}

export type RunStatus = "running" | "succeeded" | "failed";

export type RunInfo = { status: RunStatus; datasetId: string | null; message: string | null };

const RUNNING = new Set(["READY", "RUNNING"]);
// a timed-out or aborted run may still have scraped some products: try its dataset
const FINISHED = new Set(["SUCCEEDED", "TIMED-OUT", "ABORTED"]);

export class ApifyError extends Error {}

export type ApifyClient = {
  startRun(marketplace: ProductMarketplace, query: string): Promise<string>;
  getRun(runId: string): Promise<RunInfo>;
  getItems(datasetId: string, limit: number): Promise<unknown[]>;
};

export function createApifyClient(config: ApifyConfig, fetcher: typeof fetch = fetch): ApifyClient {
  const call = async (path: string, init?: RequestInit) => {
    const res = await fetcher(`${API}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json", ...init?.headers },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new ApifyError(`apify ${res.status}: ${body.slice(0, 200)}`);
    }
    return res.json() as Promise<unknown>;
  };

  return {
    async startRun(marketplace, query) {
      const actor = encodeURIComponent(config.actors[marketplace]);
      // timeout bounds a stuck run; maxItems bounds what a pay-per-result actor can charge
      const params = new URLSearchParams({ timeout: "180", maxItems: String(config.perQuery) });
      const body = (await call(`/acts/${actor}/runs?${params}`, {
        method: "POST",
        body: JSON.stringify(actorInput(marketplace, query, config.perQuery)),
      })) as { data?: { id?: unknown } };
      const id = body.data?.id;
      if (typeof id !== "string" || !/^[A-Za-z0-9]{5,40}$/.test(id)) throw new ApifyError("apify: no run id");
      return id;
    },

    async getRun(runId) {
      if (!/^[A-Za-z0-9]{5,40}$/.test(runId)) throw new ApifyError("apify: bad run id");
      const body = (await call(`/actor-runs/${runId}`)) as {
        data?: { status?: string; defaultDatasetId?: string; statusMessage?: string };
      };
      const raw = body.data?.status ?? "";
      const status: RunStatus = RUNNING.has(raw) ? "running" : FINISHED.has(raw) ? "succeeded" : "failed";
      return {
        status,
        datasetId: typeof body.data?.defaultDatasetId === "string" ? body.data.defaultDatasetId : null,
        message: body.data?.statusMessage ?? (status === "failed" ? raw : null),
      };
    },

    async getItems(datasetId, limit) {
      if (!/^[A-Za-z0-9]{5,40}$/.test(datasetId)) throw new ApifyError("apify: bad dataset id");
      const params = new URLSearchParams({ clean: "true", format: "json", limit: String(limit) });
      const body = await call(`/datasets/${datasetId}/items?${params}`);
      return Array.isArray(body) ? body : [];
    },
  };
}
