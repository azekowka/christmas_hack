import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runDraw } from "@/lib/draw/run";
import { adminClient, createdGroups, createdUsers, createGroup, enabled, makeUser, type Client, type User } from "./helpers";

type Gift = { id: string; title: string | null; opened: boolean; holder_id: string | null; mine: boolean };
type Game = { status: string; players: string[]; current_player: string | null; gifts: Gift[] };

describe.skipIf(!enabled)("grinch (white elephant) round", () => {
  let admin: Client;
  let org: User, b: User, c: User, outsider: User;
  let byId: Map<string, User>;
  let groupId: string;

  const state = async (u: User) => {
    const { data, error } = await u.client.rpc("grinch_state", { p_group_id: groupId });
    expect(error).toBeNull();
    return data as unknown as Game;
  };
  const current = async () => byId.get((await state(org)).current_player!)!;
  const move = (u: User, fn: "grinch_open_gift" | "grinch_steal", giftId: string) =>
    u.client.rpc(fn, { p_group_id: groupId, p_gift_id: giftId });
  // a wrapped gift the player may open: not their own unless nothing else is left
  const pickWrapped = async (u: User) => {
    const wrapped = (await state(u)).gifts.filter((g) => !g.opened);
    return (wrapped.find((g) => !g.mine) ?? wrapped[0]).id;
  };

  beforeAll(async () => {
    admin = adminClient();
    [org, b, c, outsider] = await Promise.all(["Гринч Орг", "Бека", "Сая", "Чужой"].map((n, i) => makeUser(admin, n, 100 + i)));
    byId = new Map([org, b, c].map((u) => [u.id, u]));
    const g = await createGroup(org, "Гринч-тест");
    groupId = g.id;
    for (const u of [b, c]) expect((await u.client.rpc("join_group", { p_code: g.code })).error).toBeNull();
  });

  afterAll(async () => {
    if (!admin) return;
    for (const id of createdGroups) await admin.from("groups").delete().eq("id", id);
    for (const id of createdUsers) await admin.auth.admin.deleteUser(id);
  });

  it("opens only after the draw and only by the organizer", async () => {
    expect((await org.client.rpc("grinch_open_round", { p_group_id: groupId })).error?.message).toContain("grinch_before_draw");
    expect((await runDraw(groupId, { automatic: false })).ok).toBe(true);
    expect((await b.client.rpc("grinch_open_round", { p_group_id: groupId })).error?.message).toContain("not_organizer");
    expect((await org.client.rpc("grinch_open_round", { p_group_id: groupId })).error).toBeNull();
  });

  it("keeps gift contents and their owners secret", async () => {
    for (const [u, title] of [[org, "Носки"], [b, "Кружка"], [c, "Мыло"]] as const) {
      const { error } = await u.client.rpc("grinch_add_gift", { p_group_id: groupId, p_title: title, p_wrapping: `коробка ${title.length}` });
      expect(error).toBeNull();
    }
    const outsiderAdd = await outsider.client.rpc("grinch_add_gift", { p_group_id: groupId, p_title: "x", p_wrapping: "y" });
    expect(outsiderAdd.error?.message).toContain("not_a_member");

    const seen = await state(b);
    expect(seen.gifts).toHaveLength(3);
    expect(seen.gifts.filter((g) => g.title)).toEqual([expect.objectContaining({ mine: true, title: "Кружка" })]);
    expect(JSON.stringify(seen)).not.toContain(org.id);
    expect(JSON.stringify(seen)).not.toContain(c.id);
    const direct = await b.client.from("grinch_gifts").select("*");
    expect(direct.data ?? []).toHaveLength(0);
  });

  it("plays a full round with a steal", async () => {
    expect((await b.client.rpc("grinch_start", { p_group_id: groupId })).error?.message).toContain("not_organizer");
    expect((await org.client.rpc("grinch_start", { p_group_id: groupId })).error).toBeNull();
    const started = await state(org);
    expect(started.status).toBe("playing");
    expect([...started.players].sort()).toEqual([org.id, b.id, c.id].sort());

    const p1 = await current();
    const notP1 = [org, b, c].find((u) => u !== p1)!;
    expect((await move(notP1, "grinch_open_gift", await pickWrapped(notP1))).error?.message).toContain("grinch_not_your_turn");

    const firstGift = await pickWrapped(p1);
    expect((await move(p1, "grinch_open_gift", firstGift)).error).toBeNull();
    const p2 = await current();
    expect(p2).not.toBe(p1);

    // p2 steals from p1 → p1 moves at once and can't steal it straight back
    expect((await move(p2, "grinch_steal", firstGift)).error).toBeNull();
    expect(await current()).toBe(p1);
    expect((await move(p1, "grinch_steal", firstGift)).error?.message).toContain("grinch_no_steal_back");

    expect((await move(p1, "grinch_open_gift", await pickWrapped(p1))).error).toBeNull();
    const p3 = await current();
    expect((await move(p3, "grinch_open_gift", await pickWrapped(p3))).error).toBeNull();

    const end = await state(org);
    expect(end.status).toBe("done");
    expect(new Set(end.gifts.map((g) => g.holder_id))).toEqual(new Set([org.id, b.id, c.id]));
    expect(end.gifts.every((g) => g.opened && g.title)).toBe(true);
  });
});
