import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";
import { getSession } from "@/lib/auth/session";
import type { Database } from "@/lib/database.types";
import { publicEnv } from "@/lib/env";
import { mintSupabaseToken } from "@/lib/supabase/token";

/**
 * Supabase client acting as the signed-in user (RLS applies).
 * Use in Server Components, Server Actions and Route Handlers.
 *
 * Sessions belong to Better Auth: for a signed-in user we mint a short-lived
 * Supabase JWT (sub = user id), so `auth.uid()` in RLS and RPCs keeps working.
 * Signed-out requests run as `anon`, which RLS rejects.
 */
export const createClient = cache(async () => {
  const session = await getSession();
  const minted = session ? await mintSupabaseToken(session.user.id) : null;
  return createSupabaseClient<Database>(publicEnv.supabaseUrl(), publicEnv.supabaseKey(), {
    accessToken: async () => minted?.token ?? null,
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
});
