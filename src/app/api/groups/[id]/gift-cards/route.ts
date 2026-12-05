import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getI18n } from "@/i18n/server";
import { getCurrentUser } from "@/lib/auth";
import { aiCardsFor } from "@/lib/gifts/ai-service";
import { isUuid } from "@/lib/groups";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const bodySchema = z.object({ queuedTitles: z.array(z.string().max(120)).max(150) });

/**
 * AI cards for the swipe deck. A route handler, not a server action: the
 * browser runs server actions one at a time, and a slow AI call would hold
 * back every swipe being saved behind it.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/groups/[id]/gift-cards">) {
  // Same-origin JSON only: a cross-site form post must not spend the AI budget.
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== request.nextUrl.host) {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ ok: false, error: "unsupported" }, { status: 415 });
  }

  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const { t, locale } = await getI18n();
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!isUuid(id) || !body.success) {
    return NextResponse.json({ ok: false, error: t.errors.validation }, { status: 400 });
  }

  const supabase = await createClient();
  const result = await aiCardsFor({ supabase, t, locale, groupId: id, userId: user.id }, body.data.queuedTitles);
  return NextResponse.json(result);
}
