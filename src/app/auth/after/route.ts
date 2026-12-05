import { NextResponse, type NextRequest } from "next/server";
import { LOCALES, type Locale } from "@/i18n";
import { safeNext } from "@/lib/auth";
import { getSession } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Landing point after Google / Telegram / e-mail-link sign-in. Carries the
 * language chosen in the profile over to this browser (cookie), then
 * continues to the page the user wanted.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login?error=oauth", origin));

  const response = NextResponse.redirect(new URL(safeNext(searchParams.get("next")), origin));
  const { data } = await createAdminClient().from("profiles").select("locale").eq("id", session.user.id).single();
  if (data?.locale && LOCALES.includes(data.locale as Locale)) {
    response.cookies.set("locale", data.locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  }
  return response;
}
