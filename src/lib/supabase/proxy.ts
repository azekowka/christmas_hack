import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authCookieOptions, TELEGRAM_COOKIE } from "@/lib/cookie-options";
import type { Database } from "@/lib/database.types";

/** Routes reachable without an account. Everything else requires login. */
const PUBLIC_PATHS = [
  "/",
  "/login",
  "/register",
  "/forgot-password",
  "/auth",
  "/privacy",
  "/tg",
  "/api/cron",
  "/api/telegram",
];

function isPublic(pathname: string) {
  return PUBLIC_PATHS.some((p) =>
    p === "/" ? pathname === "/" : pathname === p || pathname.startsWith(`${p}/`),
  );
}

/**
 * Refreshes the Supabase session cookie on every request and redirects
 * anonymous visitors of private pages to /login (to /tg inside Telegram).
 * This is only an optimistic check for UX — real authorization happens in
 * Postgres (RLS + checked RPCs).
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
    {
      cookieOptions: authCookieOptions(request.cookies.has(TELEGRAM_COOKIE)),
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers ?? {}).forEach(([key, value]) =>
            response.headers.set(key, value),
          );
        },
      },
    },
  );

  // Do not run code between createServerClient and getClaims():
  // it refreshes the session if needed.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;

  const { pathname, search } = request.nextUrl;

  if (!user && !isPublic(pathname)) {
    const url = request.nextUrl.clone();
    // inside Telegram the signed launch data signs the user in again, no password needed
    url.pathname = request.cookies.has(TELEGRAM_COOKIE) ? "/tg" : "/login";
    url.search = "";
    url.searchParams.set("next", `${pathname}${search}`);
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }

  if (user && (pathname === "/login" || pathname === "/register")) {
    const redirect = NextResponse.redirect(sameSiteTarget(request, request.nextUrl.searchParams.get("next")));
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }

  return response;
}

/** Where to send an already signed-in user: only same-site paths (no open redirects). */
function sameSiteTarget(request: NextRequest, next: string | null) {
  const fallback = new URL("/groups", request.url);
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  const url = new URL(next, request.url);
  return url.origin === request.nextUrl.origin ? url : fallback;
}
