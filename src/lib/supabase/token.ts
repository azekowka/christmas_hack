import "server-only";
import { SignJWT } from "jose";
import { serverEnv } from "@/lib/env";

/** Lifetime of the Supabase access token. Short: it is re-minted from the Better Auth session. */
export const SUPABASE_TOKEN_TTL = 600;

/**
 * Better Auth → Supabase bridge. Signs a JWT that PostgREST, Storage and
 * Realtime accept as a signed-in user: `auth.uid()` in RLS and RPCs is `sub`.
 * Only call it for a user that Better Auth has just authenticated.
 */
export async function mintSupabaseToken(userId: string, ttl = SUPABASE_TOKEN_TTL) {
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const token = await new SignJWT({ role: "authenticated" })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(userId)
    .setAudience("authenticated")
    .setIssuedAt()
    .setExpirationTime(exp)
    .sign(new TextEncoder().encode(serverEnv.supabaseJwtSecret()));
  return { token, exp };
}
