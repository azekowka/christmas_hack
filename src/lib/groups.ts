import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { requireUser } from "@/lib/auth";
import { runDraw } from "@/lib/draw/run";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: string) => UUID.test(v);

export type Member = {
  user_id: string;
  role: "organizer" | "member";
  joined_at: string;
  display_name: string;
  avatar_url: string | null;
  team: string | null;
};

/**
 * Everything a group page needs, loaded as the signed-in user (RLS applies:
 * non-members get a 404). If the draw date has passed, the draw runs here
 * on the server first, so it happens on time even without frequent cron.
 */
export const getGroupContext = cache(async (groupId: string) => {
  const { user, profile, supabase } = await requireUser();
  if (!isUuid(groupId)) notFound();

  const load = () => supabase.from("groups").select("*").eq("id", groupId).maybeSingle();
  let { data: group } = await load();
  if (!group) notFound();

  if (group.status === "open" && !group.draw_error && new Date(group.draw_at) <= new Date()) {
    await runDraw(group.id, { automatic: true });
    ({ data: group } = await load());
    if (!group) notFound();
  }

  const { data: rows } = await supabase
    .from("group_members")
    .select("user_id, role, joined_at, team, profile:profiles(display_name, avatar_url)")
    .eq("group_id", groupId)
    .order("joined_at");

  const members: Member[] = (rows ?? []).map((r) => ({
    user_id: r.user_id,
    role: r.role,
    joined_at: r.joined_at,
    display_name: r.profile?.display_name ?? "—",
    avatar_url: r.profile?.avatar_url ?? null,
    team: r.team,
  }));
  const me = members.find((m) => m.user_id === user.id);
  if (!me) notFound();

  return {
    user,
    profile,
    supabase,
    group,
    members,
    memberById: new Map(members.map((m) => [m.user_id, m])),
    isOrganizer: me.role === "organizer",
  };
});

type PairState = {
  thread_id: string;
  gift_sent_at: string | null;
  delivery_note: string | null;
  pickup_code: string | null;
  gift_received_at: string | null;
  revealed_at: string | null;
  thanks_message: string | null;
  thanks_at: string | null;
  gift_photo_path: string | null;
  unread: number;
};

export type MyExchange = {
  as_santa: (PairState & { receiver_id: string; gift_bought_at: string | null }) | null;
  as_recipient: (PairState & { gift_bought: boolean; santa_id: string | null }) | null;
};

export async function getMyExchange(groupId: string): Promise<MyExchange> {
  const { supabase } = await getGroupContext(groupId);
  const { data } = await supabase.rpc("get_my_exchange", { p_group_id: groupId });
  return (data as MyExchange | null) ?? { as_santa: null, as_recipient: null };
}
