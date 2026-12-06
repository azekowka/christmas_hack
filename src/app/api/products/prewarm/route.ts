import { NextResponse, type NextRequest } from "next/server";
import { hasCronSecret } from "@/lib/cron-auth";
import { bankQueries, prewarmStep } from "@/lib/products/prewarm";
import { PRODUCT_MARKETPLACES, isProductMarketplace } from "@/lib/products/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Fills the product cache for the swipe-card bank before a demo, so the
 * first person to open a card gets products instantly. Service endpoint:
 * `Authorization: Bearer $CRON_SECRET`. One call is one small step; run
 * `node scripts/prewarm-products.mjs` to repeat it until everything is ready.
 *
 *   ?starts=2      new queries to start in this step (each = one run per shop)
 *   ?mp=wb         only some marketplaces (default: wb,ozon)
 *   ?q=термос&q=…  extra queries besides the bank
 */
export async function GET(request: NextRequest) {
  if (!hasCronSecret(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const params = request.nextUrl.searchParams;
  const starts = Math.min(10, Math.max(0, Number(params.get("starts") ?? 2) || 0));
  const mp = (params.get("mp") ?? "").split(",").filter(isProductMarketplace);
  const extra = params.getAll("q").map((q) => q.slice(0, 120));
  try {
    const report = await prewarmStep({
      queries: [...bankQueries(), ...extra],
      marketplaces: mp.length ? mp : [...PRODUCT_MARKETPLACES],
      maxStarts: starts,
    });
    return NextResponse.json(report);
  } catch (error) {
    console.error("[products/prewarm]", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "failed" }, { status: 500 });
  }
}
