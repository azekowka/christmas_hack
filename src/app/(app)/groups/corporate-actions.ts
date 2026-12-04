"use server";

import { after } from "next/server";
import { fmt } from "@/i18n";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { parseInviteCsv } from "@/lib/csv";
import type { ActionState } from "@/lib/errors";
import { isUuid } from "@/lib/groups";
import { emailConfigured, sendInviteEmails } from "@/lib/notifications/email";
import { getOrigin } from "@/lib/url";
import { assertUuid, fail, refreshGroup } from "./action-utils";

const MAX_CSV_BYTES = 256 * 1024;
const MAX_ROWS = 500;

/** CSV file or pasted rows → invites (organizer only, before the draw — checked in import_invites()). */
export async function importInvites(groupId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  assertUuid(groupId);
  const t = await getT();
  const { supabase } = await requireUser();

  const file = formData.get("file");
  let text = String(formData.get("text") ?? "");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_CSV_BYTES) return { error: t.errors.csv_too_many };
    text = `${await file.text()}\n${text}`;
  }
  if (text.length > MAX_CSV_BYTES) return { error: t.errors.csv_too_many };

  const { rows, invalid } = parseInviteCsv(text);
  if (rows.length === 0) return { error: t.errors.csv_empty };
  if (rows.length > MAX_ROWS) return { error: t.errors.csv_too_many };

  const { data, error } = await supabase.rpc("import_invites", { p_group_id: groupId, p_rows: rows });
  if (error) return fail(error);
  const r = data as { added: number; updated: number; members: number; invalid: number };
  refreshGroup(groupId);
  return { ok: true, message: fmt(t.corporate.importResult, { ...r, invalid: r.invalid + invalid }) };
}

/**
 * Mails the group link to invites that have not joined yet. claim_invites_to_send()
 * checks the organizer and throttles repeats; the letters go out after the response.
 */
export async function sendInvites(groupId: string, inviteId?: string): Promise<ActionState> {
  assertUuid(groupId);
  if (inviteId !== undefined) assertUuid(inviteId);
  const t = await getT();
  const { profile, supabase } = await requireUser();
  if (!emailConfigured()) return { error: t.corporate.noSmtp };

  const { data: group } = await supabase.from("groups").select("name, invite_code").eq("id", groupId).single();
  if (!group) return { error: t.errors.not_a_member };
  const { data: invites, error } = await supabase.rpc("claim_invites_to_send", {
    p_group_id: groupId,
    p_ids: inviteId ? [inviteId] : undefined,
  });
  if (error) return fail(error);

  const url = `${await getOrigin()}/join/${group.invite_code}`;
  const vars = { name: profile.display_name, group: group.name, code: group.invite_code };
  after(async () => {
    await sendInviteEmails(invites ?? [], {
      subject: fmt(t.corporate.inviteEmailSubject, vars),
      text: (name) => fmt(t.corporate.inviteEmailText, { ...vars, hello: name ? `${name}, ` : "" }),
      cta: t.join.joinButton,
      url,
      footer: t.corporate.inviteEmailFooter,
    }).catch((e) => console.error("[email] invites", e));
  });
  refreshGroup(groupId);
  return { ok: true, message: fmt(t.corporate.sentResult, { count: invites?.length ?? 0 }) };
}

export async function removeInvite(groupId: string, inviteId: string): Promise<ActionState> {
  assertUuid(groupId, inviteId);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("group_invites").delete().eq("id", inviteId).eq("group_id", groupId);
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}

export async function setMemberTeam(
  groupId: string,
  userId: string,
  _: ActionState,
  formData: FormData,
): Promise<ActionState> {
  assertUuid(groupId);
  if (!isUuid(userId)) throw new Error("invalid id");
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("set_member_team", {
    p_group_id: groupId,
    p_user_id: userId,
    p_team: String(formData.get("team") ?? "").slice(0, 60),
  });
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}

export async function excludeWithinTeams(groupId: string): Promise<ActionState> {
  assertUuid(groupId);
  const t = await getT();
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("exclude_within_teams", { p_group_id: groupId });
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true, message: fmt(t.corporate.excludeTeamsResult, { count: data ?? 0 }) };
}
