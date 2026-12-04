"use client";

import { createBrowserClient } from "@supabase/ssr";
import { authCookieOptions, TELEGRAM_COOKIE } from "@/lib/cookie-options";
import type { Database } from "@/lib/database.types";

let browserClient: ReturnType<typeof createBrowserClient<Database>> | undefined;

/** Browser Supabase client (singleton). RLS applies — it only ever has the user's own rights. */
export function createClient() {
  const inTelegram =
    typeof document !== "undefined" && document.cookie.split("; ").some((c) => c.startsWith(`${TELEGRAM_COOKIE}=`));
  browserClient ??= createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
    { cookieOptions: authCookieOptions(inTelegram) },
  );
  return browserClient;
}

type BrowserSupabase = ReturnType<typeof createClient>;
type Channel = ReturnType<BrowserSupabase["channel"]>;

/**
 * Subscribes to a Realtime channel as the signed-in user. The session is read
 * from cookies asynchronously, so the token must be handed to Realtime before
 * joining — otherwise the join happens as `anon` and RLS rejects it.
 * Returns an unsubscribe function for useEffect cleanup.
 */
export function subscribeAsUser(build: (supabase: BrowserSupabase) => Channel): () => void {
  const supabase = createClient();
  let channel: Channel | null = null;
  let cancelled = false;
  void (async () => {
    await supabase.realtime.setAuth();
    if (!cancelled) channel = build(supabase).subscribe();
  })();
  return () => {
    cancelled = true;
    if (channel) void supabase.removeChannel(channel);
  };
}
