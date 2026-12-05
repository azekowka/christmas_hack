import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { serverEnv } from "@/lib/env";

/**
 * Service endpoints (cron, Telegram setup) require
 * `Authorization: Bearer $CRON_SECRET` — Vercel Cron sends it by itself.
 */
export function hasCronSecret(request: NextRequest) {
  const secret = serverEnv.cronSecret();
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
