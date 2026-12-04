import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runDraw } from "@/lib/draw/run";
import { adminClient, createdGroups, createdUsers, createGroup, enabled, makeUser, type Client, type User } from "./helpers";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

describe.skipIf(!enabled)("draw proof (commitment for OpenTimestamps)", () => {
  let admin: Client;
  let org: User, b: User, c: User, d: User, outsider: User;
  let groupId: string;

  const proofs = async (u: User) =>
    (await u.client.from("draw_proofs").select("version, leaves, root").eq("group_id", groupId).order("version")).data ?? [];

  const myLeaf = async (u: User) => {
    const { data } = await u.client.from("assignments").select("receiver_id, leaf_salt").eq("group_id", groupId).eq("giver_id", u.id).single();
    return sha(`${groupId}:${u.id}:${data!.receiver_id}:${data!.leaf_salt}`);
  };

  beforeAll(async () => {
    admin = adminClient();
    [org, b, c, d, outsider] = await Promise.all(["Пруф Орг", "Б", "В", "Г", "Чужой"].map((n, i) => makeUser(admin, n, 200 + i)));
    const g = await createGroup(org, "Пруф-тест");
    groupId = g.id;
    for (const u of [b, c, d]) expect((await u.client.rpc("join_group", { p_code: g.code })).error).toBeNull();
    expect((await runDraw(groupId, { automatic: false })).ok).toBe(true);
  });

  afterAll(async () => {
    if (!admin) return;
    for (const id of createdGroups) await admin.from("groups").delete().eq("id", id);
    for (const id of createdUsers) await admin.auth.admin.deleteUser(id);
  });

  it("commits once per draw and every giver finds their pair in it", async () => {
    const list = await proofs(b);
    expect(list).toHaveLength(1);
    const [p] = list;
    expect(p.leaves).toHaveLength(4);
    expect(p.root).toBe(sha(p.leaves.join("\n")));
    for (const u of [org, b, c, d]) expect(p.leaves).toContain(await myLeaf(u));
  });

  it("is hidden from outsiders, and salts stay with their giver", async () => {
    expect(await proofs(outsider)).toHaveLength(0);
    const { data } = await b.client.from("assignments").select("giver_id, leaf_salt").eq("group_id", groupId);
    expect(data).toHaveLength(1);
    expect(data![0].giver_id).toBe(b.id);
  });

  it("records a new version when the chain is rebuilt", async () => {
    expect((await d.client.rpc("leave_group", { p_group_id: groupId })).error).toBeNull();
    const list = await proofs(b);
    expect(list.map((p) => p.version)).toEqual([1, 2]);
    expect(list[1].leaves).toHaveLength(3);
    for (const u of [org, b, c]) expect(list[1].leaves).toContain(await myLeaf(u));
  });
});
