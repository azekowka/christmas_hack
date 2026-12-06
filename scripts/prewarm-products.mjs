// Fills the product cache for the swipe-card bank (Wildberries + Ozon via Apify) before a demo.
// Calls /api/products/prewarm step by step until every query is ready.
//
//   node scripts/prewarm-products.mjs                         # against http://localhost:3000
//   node scripts/prewarm-products.mjs https://your-app.vercel.app --mp=wb --starts=3
//
// Reads CRON_SECRET from .env.local (or the shell). The server needs APIFY_TOKEN.
try {
  process.loadEnvFile(".env.local");
} catch {
  /* env may come from the shell */
}

const args = process.argv.slice(2);
const site = (args.find((a) => !a.startsWith("--")) ?? process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const flag = (name, fallback) => args.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
const starts = flag("starts", "2");
const mp = flag("mp", "wb,ozon");
const secret = process.env.CRON_SECRET;
if (!secret) throw new Error("CRON_SECRET is not set (.env.local)");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (let step = 1; step <= 300; step++) {
  const res = await fetch(`${site}/api/products/prewarm?starts=${starts}&mp=${mp}`, {
    headers: { Authorization: `Bearer ${secret}` },
  });
  const report = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok || report.error) throw new Error(`prewarm failed: ${report.error ?? res.status}`);
  const { total, ready, running, waiting, failed, started } = report;
  console.log(`step ${step}: ready ${ready}/${total}, running ${running}, waiting ${waiting}, failed ${failed}, started ${started}`);
  if (!running && !waiting) {
    console.log(failed ? `done, ${failed} queries failed (run again later to retry them)` : "done");
    break;
  }
  await sleep(15_000);
}
