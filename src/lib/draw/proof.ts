import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

const CALENDARS = ["https://a.pool.opentimestamps.org", "https://b.pool.opentimestamps.org"];
// .ots file = magic + version 1 + "sha256 of the file" op + digest + the calendar's timestamp
const OTS_HEADER = Buffer.from("004f70656e54696d657374616d7073000050726f6f6600bf89e2e884e892940108", "hex");

/** Sends a root hash to an OpenTimestamps calendar; returns a .ots file (Bitcoin attestation pending). */
export async function stampRoot(rootHex: string, fetcher: typeof fetch = fetch): Promise<Buffer> {
  const digest = Buffer.from(rootHex, "hex");
  if (digest.length !== 32) throw new Error("bad root");
  let lastError: unknown;
  for (const calendar of CALENDARS) {
    try {
      const res = await fetcher(`${calendar}/digest`, {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream", Accept: "application/vnd.opentimestamps.v1" },
        body: digest,
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`calendar ${res.status}`);
      return Buffer.concat([OTS_HEADER, digest, Buffer.from(await res.arrayBuffer())]);
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

// Idempotent; called after draws, by cron and when someone opens the proof page.
export async function stampPendingProofs(groupId?: string) {
  const admin = createAdminClient();
  let query = admin.from("draw_proofs").select("id, root").is("ots", null).limit(20);
  if (groupId) query = query.eq("group_id", groupId);
  const { data } = await query;
  for (const proof of data ?? []) {
    try {
      const ots = await stampRoot(proof.root);
      await admin.from("draw_proofs").update({ ots: ots.toString("base64") }).eq("id", proof.id);
    } catch (e) {
      console.error("[proof] stamping failed", proof.id, e);
    }
  }
}
