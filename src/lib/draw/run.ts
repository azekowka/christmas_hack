import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { drawAssignments, validateAssignment, type Exclusion } from "./algorithm";

export type DrawErrorCode =
  | "not_enough_participants"
  | "impossible"
  | "already_drawn"
  | "group_not_found"
  | "draw_failed";

export type RunDrawResult =
  | { ok: true }
  | { ok: false; error: DrawErrorCode; blocked?: string[] };

/**
 * Runs the draw for a group on the server.
 *
 * Callers must have already authorized the request (organizer pressed the
 * button, or the draw date has passed). The service-role client is used only
 * to read members/exclusions and to call public.commit_draw, which locks the
 * group, re-validates every rule and stores the pairs atomically.
 */
export async function runDraw(
  groupId: string,
  { automatic }: { automatic: boolean },
): Promise<RunDrawResult> {
  const admin = createAdminClient();

  for (let attempt = 0; attempt < 3; attempt++) {
    const [{ data: group }, { data: members }, { data: exclusions }] = await Promise.all([
      admin.from("groups").select("id, status").eq("id", groupId).maybeSingle(),
      admin.from("group_members").select("user_id").eq("group_id", groupId),
      admin.from("exclusions").select("user_a, user_b").eq("group_id", groupId),
    ]);

    if (!group) return { ok: false, error: "group_not_found" };
    if (group.status !== "open") return { ok: false, error: "already_drawn" };

    const participants = (members ?? []).map((m) => m.user_id);
    const excl: Exclusion[] = (exclusions ?? []).map((e) => [e.user_a, e.user_b] as const);

    const result = drawAssignments(participants, excl);
    if (!result.ok) {
      const error: DrawErrorCode =
        result.reason === "impossible" ? "impossible" : "not_enough_participants";
      if (automatic) {
        await admin.rpc("record_draw_failure", { p_group_id: groupId, p_reason: error });
      }
      return { ok: false, error, blocked: result.reason === "impossible" ? result.blocked : [] };
    }

    // defence in depth: never store a draw that breaks the rules
    const problems = validateAssignment(participants, excl, result.pairs);
    if (problems.length > 0) {
      console.error("[draw] algorithm produced an invalid draw", { groupId, problems });
      return { ok: false, error: "draw_failed" };
    }

    const { error } = await admin.rpc("commit_draw", {
      p_group_id: groupId,
      p_pairs: result.pairs,
    });
    if (!error) return { ok: true };

    if (error.message.includes("already_drawn")) return { ok: false, error: "already_drawn" };
    if (error.message.includes("not_enough_members")) {
      return { ok: false, error: "not_enough_participants" };
    }
    // 'invalid_draw' here means membership changed between read and commit:
    // re-read and try again.
    if (!error.message.includes("invalid_draw")) {
      console.error("[draw] commit failed", { groupId, error: error.message });
      return { ok: false, error: "draw_failed" };
    }
  }
  return { ok: false, error: "draw_failed" };
}

/**
 * Automatic draws: groups whose draw date has passed. Called by the cron
 * route and lazily when members open the app, so draws happen on time even
 * on hosting plans with infrequent cron.
 */
export async function runDueDraws(groupIds?: string[]): Promise<number> {
  const admin = createAdminClient();
  let query = admin
    .from("groups")
    .select("id")
    .eq("status", "open")
    .is("draw_error", null)
    .lte("draw_at", new Date().toISOString())
    .limit(50);
  if (groupIds) {
    if (groupIds.length === 0) return 0;
    query = query.in("id", groupIds);
  }
  const { data } = await query;
  let done = 0;
  for (const { id } of data ?? []) {
    const result = await runDraw(id, { automatic: true });
    if (result.ok) done++;
  }
  return done;
}
