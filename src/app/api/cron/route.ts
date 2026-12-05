import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { stampPendingProofs } from "@/lib/draw/proof";
import { runDueDraws } from "@/lib/draw/run";
import { serverEnv } from "@/lib/env";
import { processEmailQueue } from "@/lib/notifications/email";
import { removeOrphanGiftPhotos } from "@/lib/photos";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: NextRequest) {
  const secret = serverEnv.cronSecret();
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Scheduled job (Vercel Cron sends `Authorization: Bearer $CRON_SECRET`):
 *  - runs draws whose date has passed,
 *  - queues "exchange is in 3 / 1 / 0 days" reminders (once per day each),
 *  - deletes delivery details and invites that are no longer needed, and
 *    photos of pairs that no longer exist,
 *  - sends queued e-mails,
 *  - timestamps new draw proofs in Bitcoin (OpenTimestamps).
 * Safe to call as often as you like — every step is idempotent.
 */
export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const draws = await runDueDraws();
  const { data: reminders, error } = await createAdminClient().rpc("queue_exchange_reminders");
  if (error) console.error("[cron] reminders failed", error.message);
  const { data: purged, error: purgeError } = await createAdminClient().rpc("purge_expired_personal_data");
  if (purgeError) console.error("[cron] purge failed", purgeError.message);
  const orphanPhotos = await removeOrphanGiftPhotos().catch((e) => {
    console.error("[cron] photo cleanup failed", e);
    return 0;
  });
  const emails = await processEmailQueue(200);
  await stampPendingProofs();

  return NextResponse.json({ ok: true, draws, reminders: reminders ?? 0, purged, orphanPhotos, emails });
}
