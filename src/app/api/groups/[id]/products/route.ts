import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/groups";
import { findProductsForGroup } from "@/lib/products/service";
import { PRODUCT_MARKETPLACES } from "@/lib/products/types";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const bodySchema = z.object({
  query: z.string().trim().min(1).max(120),
  marketplaces: z.array(z.enum(PRODUCT_MARKETPLACES)).min(1).max(2).default([...PRODUCT_MARKETPLACES]),
  /** Upper price of an idea, in the group currency; defaults to the group budget. */
  budget: z.number().int().positive().max(100_000_000).nullish(),
});

/**
 * Real products for a gift idea. The browser calls it again every few
 * seconds while `pending` is true: a new search runs on Apify for up to a
 * minute, and each call checks on it instead of holding a request open.
 * A route handler, not a server action: polling must not queue behind the
 * page's other actions.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/groups/[id]/products">) {
  // Same-origin JSON only: a cross-site form post must not spend the search budget.
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== request.nextUrl.host) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ error: "unsupported" }, { status: 415 });
  }

  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const t = await getT();
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!isUuid(id) || !body.success) return NextResponse.json({ error: t.errors.validation }, { status: 400 });

  try {
    const supabase = await createClient();
    const result = await findProductsForGroup(supabase, { groupId: id, ...body.data });
    if (!result) return NextResponse.json({ error: t.errors.validation }, { status: 404 });
    return NextResponse.json(result);
  } catch (error) {
    console.error("[products]", error);
    return NextResponse.json({ error: t.errors.unknown }, { status: 500 });
  }
}
