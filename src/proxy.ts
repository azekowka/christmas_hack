import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/** Routes reachable without an account. Everything else requires login. */
const PUBLIC_PATHS = [
  "/",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/auth",
  "/api/auth",
  "/api/supabase-token", // answers 401 itself; a redirect would hand the browser HTML
  "/privacy",
  "/api/cron",
  "/api/products/prewarm", // service endpoint, checks CRON_SECRET itself
  "/tg", // Telegram Mini App entry: signs in from initData itself
  "/api/telegram", // bot webhook (secret token) and setup (cron secret)
];

function isPublic(pathname: string) {
  return PUBLIC_PATHS.some((p) =>
    p === "/" ? pathname === "/" : pathname === p || pathname.startsWith(`${p}/`),
  );
}

/**
 * Optimistic check: the presence of the Better Auth session cookie decides
 * whether anonymous visitors are sent to /login. It does not validate the
 * session — real authorization happens in requireUser() and in Postgres
 * (RLS + checked RPCs).
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const signedIn = Boolean(getSessionCookie(request, { cookiePrefix: "santa" }));

  if (!signedIn && !isPublic(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // everything except static assets and images
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
