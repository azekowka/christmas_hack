// Checks the Apify actors behind product search: how long a run takes, which fields come back,
// and which hosts the images use (they must be in private.is_marketplace_image()).
//
//   node scripts/apify-probe.mjs "термокружка"
//
// Reads APIFY_TOKEN (and optional APIFY_WB_ACTOR / APIFY_OZON_ACTOR) from .env.local. Never prints the token.
try {
  process.loadEnvFile(".env.local");
} catch {
  /* env may come from the shell */
}

const token = process.env.APIFY_TOKEN;
if (!token) throw new Error("APIFY_TOKEN is not set (.env.local)");
const query = process.argv[2] ?? "термокружка";
const actors = {
  wb: [(process.env.APIFY_WB_ACTOR || "zinin~wildberries-scraper").replace("/", "~"), { searchQueries: [query], maxItemsPerQuery: 5 }],
  ozon: [(process.env.APIFY_OZON_ACTOR || "dami_studio~ozon-products-scraper").replace("/", "~"), { searchQueries: [query], maxItems: 5 }],
};

await Promise.all(
  Object.entries(actors).map(async ([mp, [actor, input]]) => {
    const started = Date.now();
    const res = await fetch(`https://api.apify.com/v2/acts/${actor}/run-sync-get-dataset-items?timeout=180&maxItems=5`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    if (!res.ok) {
      console.log(`${mp}: HTTP ${res.status} after ${seconds}s — ${(await res.text()).slice(0, 300)}`);
      return;
    }
    const rows = await res.json();
    const hosts = new Set();
    for (const r of rows) for (const u of [r.imageUrl, ...(Array.isArray(r.images) ? r.images : [])]) if (typeof u === "string") hosts.add(new URL(u).host);
    console.log(`\n${mp} (${actor}): ${rows.length} rows in ${seconds}s`);
    console.log("  fields:", Object.keys(rows[0] ?? {}).join(", "));
    console.log("  image hosts:", [...hosts].join(", ") || "none");
    for (const r of rows.slice(0, 3)) console.log("  -", r.id ?? r.sku, "|", r.name ?? r.title, "|", JSON.stringify(r.price), "|", r.url);
  }),
);
