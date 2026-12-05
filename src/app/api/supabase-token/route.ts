import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { mintSupabaseToken } from "@/lib/supabase/token";

/**
 * Hands the browser a short-lived Supabase token for Realtime and Storage
 * uploads. Same-origin only; never cached.
 */
export async function GET(request: NextRequest) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new NextResponse(null, { status: 403 });

  const session = await getSession();
  const headers = { "Cache-Control": "no-store" };
  if (!session) return NextResponse.json({ error: "not_authenticated" }, { status: 401, headers });

  const { token, exp } = await mintSupabaseToken(session.user.id);
  return NextResponse.json({ token, exp }, { headers });
}
