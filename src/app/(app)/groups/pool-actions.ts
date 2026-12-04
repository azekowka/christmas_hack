"use server";

import { z } from "zod";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import type { ActionState } from "@/lib/errors";
import { isUuid } from "@/lib/groups";
import { assertUuid, fail, fieldErrors, refreshGroup } from "./action-utils";

// Visibility (the beneficiary never sees their pool) is enforced by RLS and create_joint_gift().

const money = z.coerce.number().int().positive().max(100_000_000);

const poolSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000),
  url: z
    .string()
    .trim()
    .max(2000)
    .refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), "url"),
  target_amount: z.union([z.literal(""), money]),
  for_user_id: z.string().refine((v) => v === "" || isUuid(v)),
});

export async function createPool(groupId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  assertUuid(groupId);
  const t = await getT();
  const { supabase } = await requireUser();
  const parsed = poolSchema.safeParse({
    title: formData.get("title") ?? "",
    description: formData.get("description") ?? "",
    url: formData.get("url") ?? "",
    target_amount: formData.get("target_amount") ?? "",
    for_user_id: formData.get("for_user_id") ?? "",
  });
  if (!parsed.success) {
    return { error: t.errors.validation, fieldErrors: fieldErrors(parsed.error.issues, t.errors.validation) };
  }
  const p = parsed.data;
  const { error } = await supabase.rpc("create_joint_gift", {
    p_group_id: groupId,
    p_title: p.title,
    p_description: p.description,
    p_url: p.url,
    p_target_amount: p.target_amount === "" ? undefined : p.target_amount,
    p_for_user_id: p.for_user_id === "" ? undefined : p.for_user_id,
  });
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}

/** Pledge (or change) my share of a pool. */
export async function contribute(
  groupId: string,
  giftId: string,
  _: ActionState,
  formData: FormData,
): Promise<ActionState> {
  assertUuid(groupId, giftId);
  const t = await getT();
  const { user, supabase } = await requireUser();
  const amount = money.safeParse(formData.get("amount"));
  if (!amount.success) return { error: t.errors.validation, fieldErrors: { amount: t.errors.validation } };

  // update-then-insert: key columns are not updatable, so no upsert
  const { data: updated, error } = await supabase
    .from("joint_gift_contributions")
    .update({ amount: amount.data })
    .eq("gift_id", giftId)
    .eq("user_id", user.id)
    .select("user_id");
  if (error) return fail(error);
  if (!updated?.length) {
    const { error: insertError } = await supabase
      .from("joint_gift_contributions")
      .insert({ gift_id: giftId, user_id: user.id, amount: amount.data });
    if (insertError) return fail(insertError);
  }
  refreshGroup(groupId);
  return { ok: true };
}

export async function withdrawContribution(groupId: string, giftId: string): Promise<ActionState> {
  assertUuid(groupId, giftId);
  const { user, supabase } = await requireUser();
  const { error } = await supabase
    .from("joint_gift_contributions")
    .delete()
    .eq("gift_id", giftId)
    .eq("user_id", user.id);
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}

export async function setContributionPaid(
  groupId: string,
  giftId: string,
  userId: string,
  paid: boolean,
): Promise<ActionState> {
  assertUuid(groupId, giftId, userId);
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("set_contribution_paid", {
    p_gift_id: giftId,
    p_user_id: userId,
    p_paid: paid,
  });
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}

export async function setPoolClosed(groupId: string, giftId: string, closed: boolean): Promise<ActionState> {
  assertUuid(groupId, giftId);
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("joint_gifts")
    .update({ closed_at: closed ? new Date().toISOString() : null })
    .eq("id", giftId);
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}

export async function deletePool(groupId: string, giftId: string): Promise<ActionState> {
  assertUuid(groupId, giftId);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("joint_gifts").delete().eq("id", giftId);
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}
