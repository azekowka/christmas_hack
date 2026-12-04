import "server-only";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import type { z } from "zod";
import { getT } from "@/i18n/server";
import { errorCode, errorMessage, type ActionState } from "@/lib/errors";
import { isUuid } from "@/lib/groups";
import { processEmailQueue } from "@/lib/notifications/email";

// Bound ids come from the browser: every action re-authenticates and leaves authorization to RLS / the RPCs.

export const sendEmailsLater = () =>
  after(async () => {
    await processEmailQueue().catch((e) => console.error("[email]", e));
  });

export function refreshGroup(groupId: string) {
  revalidatePath(`/groups/${groupId}`, "layout");
  revalidatePath("/groups");
}

export async function fail(error: { message?: string; code?: string } | null): Promise<ActionState> {
  const t = await getT();
  return { error: errorMessage(t, errorCode(error)) };
}

export function assertUuid(...ids: string[]) {
  for (const id of ids) if (!isUuid(id)) throw new Error("invalid id");
}

export function fieldErrors(issues: z.core.$ZodIssue[] | undefined, message: string) {
  const out: Record<string, string> = {};
  for (const i of issues ?? []) out[String(i.path[0])] ??= message;
  return out;
}
