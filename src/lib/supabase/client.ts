"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/lib/database.types";

/** Refresh the Supabase token this long before it expires (seconds). */
const REFRESH_MARGIN = 60;

let cached: { token: string; exp: number } | null = null;
let inflight: Promise<string | null> | null = null;

/**
 * Supabase access token for the signed-in user, minted by our server from the
 * Better Auth session. Kept in memory; concurrent callers share one request.
 */
async function getAccessToken(): Promise<string | null> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.exp - REFRESH_MARGIN > now) return cached.token;
  inflight ??= (async () => {
    try {
      const res = await fetch("/api/supabase-token", { cache: "no-store", credentials: "same-origin" });
      if (!res.ok) {
        cached = null;
        return null;
      }
      cached = (await res.json()) as { token: string; exp: number };
      return cached.token;
    } catch {
      return null;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

let browserClient: ReturnType<typeof createBrowserClient<Database>> | undefined;

/** Browser Supabase client (singleton). RLS applies — it only ever has the user's own rights. */
export function createClient() {
  browserClient ??= createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
    { accessToken: getAccessToken },
  );
  return browserClient;
}

type BrowserSupabase = ReturnType<typeof createClient>;
type Channel = ReturnType<BrowserSupabase["channel"]>;

/**
 * Subscribes to a Realtime channel as the signed-in user. The token is
 * fetched first and handed to Realtime before joining — otherwise the join
 * happens as `anon` and RLS rejects it.
 * Returns an unsubscribe function for useEffect cleanup.
 */
export function subscribeAsUser(build: (supabase: BrowserSupabase) => Channel): () => void {
  const supabase = createClient();
  let channel: Channel | null = null;
  let cancelled = false;
  void (async () => {
    await getAccessToken();
    await supabase.realtime.setAuth();
    if (!cancelled) channel = build(supabase).subscribe();
  })();
  return () => {
    cancelled = true;
    if (channel) void supabase.removeChannel(channel);
  };
}
