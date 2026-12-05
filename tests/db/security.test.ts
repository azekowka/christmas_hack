/**
 * End-to-end security tests against a real Supabase (local stack).
 * They talk to the same HTTP API the browser uses, as real signed-in users,
 * and prove that pairs never leak — not even to the organizer.
 *
 * Users live in Better Auth: they are inserted straight into better_auth."user"
 * (ADMIN_DATABASE_URL, a superuser connection) and act through a Supabase JWT
 * minted exactly like the app does (SUPABASE_JWT_SECRET = the project's secret).
 *
 *   npx supabase start && npm run test:db
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Client as PgClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/database.types";
import { runDraw } from "@/lib/draw/run";
import { validateAssignment } from "@/lib/draw/algorithm";
import { mintSupabaseToken } from "@/lib/supabase/token";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* env may come from the shell */
}

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SECRET = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
// These tests create and delete users: never point them at a hosted project.
const isLocal = !!URL && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(URL);
if (process.env.RUN_DB_TESTS === "1" && URL && !isLocal) {
  throw new Error("DB tests run only against the local Supabase stack (http://127.0.0.1:54321). Set its env vars in the shell.");
}
const ADMIN_DB = process.env.ADMIN_DATABASE_URL;
const enabled =
  process.env.RUN_DB_TESTS === "1" && isLocal && !!KEY && !!SECRET && !!ADMIN_DB && !!process.env.SUPABASE_JWT_SECRET;

let pg: PgClient;

type Client = SupabaseClient<Database>;
type User = { id: string; name: string; client: Client };

const runId = Date.now();
const createdUsers: string[] = [];
const createdGroups: string[] = [];

function anonClient(): Client {
  return createClient<Database>(URL!, KEY!, { auth: { persistSession: false } });
}

function adminClient(): Client {
  return createClient<Database>(URL!, SECRET!, { auth: { persistSession: false } });
}

async function makeUser(_admin: Client, name: string, i: number): Promise<User> {
  const email = `santa-test-${runId}-${i}@example.com`;
  const { rows } = await pg.query<{ id: string }>(
    `insert into better_auth."user" (name, email, "emailVerified") values ($1, $2, true) returning id`,
    [name, email],
  );
  const id = rows[0].id;
  createdUsers.push(id);
  const { token } = await mintSupabaseToken(id, 3600);
  const client = createClient<Database>(URL!, KEY!, {
    accessToken: async () => token,
    auth: { persistSession: false },
  });
  return { id, name, client };
}

function isoDate(daysFromNow: number) {
  const d = new Date(Date.now() + daysFromNow * 86_400_000);
  return d.toISOString().slice(0, 10);
}

async function createGroup(owner: User, name: string) {
  const { data, error } = await owner.client.rpc("create_group", {
    p_name: name,
    p_budget: 5000,
    p_currency: "KZT",
    p_draw_at: new Date(Date.now() + 86_400_000).toISOString(),
    p_exchange_date: isoDate(10),
    p_timezone: "Asia/Almaty",
  });
  if (error) throw error;
  createdGroups.push(data);
  const { data: g } = await owner.client.from("groups").select("invite_code").eq("id", data).single();
  return { id: data, code: g!.invite_code };
}

describe.skipIf(!enabled)("database security (RLS + RPC) — real API, real users", () => {
  let admin: Client;
  let org: User, b: User, c: User, d: User, outsider: User;
  let all: User[];
  let groupId: string;
  let code: string;
  const santaOf = new Map<string, string>(); // receiver -> giver (ground truth, via service role)

  beforeAll(async () => {
    pg = new PgClient({ connectionString: ADMIN_DB });
    await pg.connect();
    admin = adminClient();
    [org, b, c, d, outsider] = await Promise.all(
      ["Организатор Ольга", "Болат", "Ценя", "Дана", "Посторонний"].map((n, i) =>
        makeUser(admin, n, i),
      ),
    );
    all = [org, b, c, d];
    ({ id: groupId, code } = await createGroup(org, "Офис 2027"));
    // invite codes are forgiving: lower case, spaces and dashes are fine
    const messy = `${code.slice(0, 4).toLowerCase()}-${code.slice(4)}`;
    for (const u of [b, c, d]) {
      const { error } = await u.client.rpc("join_group", { p_code: messy });
      expect(error).toBeNull();
    }
  });

  afterAll(async () => {
    if (!admin) return;
    for (const id of createdGroups) await admin.from("groups").delete().eq("id", id);
    if (createdUsers.length) await pg.query(`delete from better_auth."user" where id = any($1::uuid[])`, [createdUsers]);
    await pg.end();
  });

  it("anonymous visitors cannot read anything", async () => {
    const anon = anonClient();
    for (const table of ["groups", "group_members", "assignments", "messages", "profiles", "wishlist_items"] as const) {
      const { data } = await anon.from(table).select("*");
      expect(data ?? []).toHaveLength(0);
    }
    const { error } = await anon.rpc("get_invite_preview", { p_code: code });
    expect(error).not.toBeNull();
  });

  it("an outsider sees nothing of the group", async () => {
    expect((await outsider.client.from("groups").select("*").eq("id", groupId)).data).toHaveLength(0);
    expect((await outsider.client.from("group_members").select("*").eq("group_id", groupId)).data).toHaveLength(0);
    const { error } = await outsider.client.rpc("get_group_progress", { p_group_id: groupId });
    expect(error?.message).toContain("not_a_member");
  });

  it("members see each other's names, but e-mails are never exposed", async () => {
    const { data } = await b.client.from("profiles").select("*");
    const names = (data ?? []).map((p) => p.display_name).sort();
    expect(names).toEqual([org.name, b.name, c.name, d.name].sort());
    expect(JSON.stringify(data)).not.toContain("@example.com");
  });

  it("the private helper schema is not reachable through the API", async () => {
    const { error } = await b.client
      .schema("private" as "public")
      .rpc("is_santa_of" as "get_reveals", { p_group_id: groupId } as never);
    expect(error).not.toBeNull();
  });

  it("only the organizer can manage exclusions", async () => {
    const [a1, a2] = [b.id, c.id].sort();
    const denied = await b.client.from("exclusions").insert({ group_id: groupId, user_a: a1, user_b: a2 });
    expect(denied.error).not.toBeNull();

    const [x1, x2] = [org.id, b.id].sort();
    const ok = await org.client.from("exclusions").insert({ group_id: groupId, user_a: x1, user_b: x2 });
    expect(ok.error).toBeNull();
    // members cannot even read the exclusions
    expect((await c.client.from("exclusions").select("*")).data).toHaveLength(0);
  });

  it("users cannot run, forge or write a draw themselves", async () => {
    const forged = [
      { giver: b.id, receiver: c.id },
      { giver: c.id, receiver: d.id },
      { giver: d.id, receiver: org.id },
      { giver: org.id, receiver: b.id },
    ];
    for (const u of [org, b]) {
      const { error } = await u.client.rpc("commit_draw", { p_group_id: groupId, p_pairs: forged });
      expect(error).not.toBeNull();
      const ins = await u.client
        .from("assignments")
        .insert({ group_id: groupId, giver_id: u.id, receiver_id: c.id });
      expect(ins.error).not.toBeNull();
    }
  });

  it("the server draw is valid and respects exclusions", async () => {
    const result = await runDraw(groupId, { automatic: false });
    expect(result).toEqual({ ok: true });

    const { data: pairs } = await admin.from("assignments").select("giver_id, receiver_id").eq("group_id", groupId);
    expect(pairs).toHaveLength(4);
    const problems = validateAssignment(
      all.map((u) => u.id),
      [[org.id, b.id]],
      pairs!.map((p) => ({ giver: p.giver_id, receiver: p.receiver_id })),
    );
    expect(problems).toEqual([]);
    for (const p of pairs!) santaOf.set(p.receiver_id, p.giver_id);

    // a second draw is refused
    expect(await runDraw(groupId, { automatic: false })).toEqual({ ok: false, error: "already_drawn" });
  });

  it("each member sees ONLY their own pair — the organizer included", async () => {
    for (const u of all) {
      const { data, error } = await u.client.from("assignments").select("*");
      expect(error).toBeNull();
      expect(data).toHaveLength(1);
      expect(data![0].giver_id).toBe(u.id);

      // asking "who gives to me?" directly returns nothing
      const mine = await u.client.from("assignments").select("*").eq("receiver_id", u.id);
      expect(mine.data).toHaveLength(0);
    }
  });

  it("no API response a receiver gets contains their Santa's id or name", async () => {
    for (const u of all) {
      const santaId = santaOf.get(u.id)!;
      const santa = all.find((x) => x.id === santaId)!;
      const { data: exchange } = await u.client.rpc("get_my_exchange", { p_group_id: groupId });
      const asRecipient = JSON.stringify((exchange as { as_recipient: unknown }).as_recipient);
      expect(asRecipient).not.toContain(santaId);
      expect((exchange as { as_recipient: { santa_id: string | null } }).as_recipient.santa_id).toBeNull();

      const { data: progress } = await u.client.rpc("get_group_progress", { p_group_id: groupId });
      expect(JSON.stringify(progress)).not.toContain(santaId);

      // "X joined the group" may name anyone; every other notification must not
      // point at the Santa
      const { data: notes } = await u.client.from("notifications").select("*").neq("type", "member_joined");
      expect(JSON.stringify(notes)).not.toContain(santaId);
      expect(JSON.stringify(notes)).not.toContain(santa.name);
    }
  });

  it("a wishlist is visible only to its owner and to the owner's Santa", async () => {
    const add = await c.client
      .from("wishlist_items")
      .insert({ group_id: groupId, user_id: c.id, title: "Тёплые носки", url: "https://example.com/socks" });
    expect(add.error).toBeNull();
    await c.client.from("wishlists").update({ dont_gift: "Сладкое", sizes: "M" }).eq("group_id", groupId).eq("user_id", c.id);

    // nobody can write into someone else's wishlist
    const forged = await b.client.from("wishlist_items").insert({ group_id: groupId, user_id: c.id, title: "x" });
    expect(forged.error).not.toBeNull();

    for (const u of all) {
      const items = (await u.client.from("wishlist_items").select("*").eq("user_id", c.id)).data ?? [];
      const wl = (await u.client.from("wishlists").select("*").eq("user_id", c.id)).data ?? [];
      const allowed = u.id === c.id || santaOf.get(c.id) === u.id;
      expect(items.length, `${u.name} items`).toBe(allowed ? 1 : 0);
      expect(wl.length, `${u.name} wishlist`).toBe(allowed ? 1 : 0);
    }
  });

  it("anonymous chat: both sides talk, nobody else can read, no ids in messages", async () => {
    const santa = all.find((u) => u.id === santaOf.get(c.id))!;
    const sent = await santa.client.rpc("send_message", { p_group_id: groupId, p_as: "santa", p_body: "Привет! Какой цвет любишь?" });
    expect(sent.error).toBeNull();
    expect(JSON.stringify(sent.data)).not.toContain(santa.id);

    const { data: exchange } = await c.client.rpc("get_my_exchange", { p_group_id: groupId });
    const threadId = (exchange as { as_recipient: { thread_id: string; unread: number } }).as_recipient.thread_id;
    expect((exchange as { as_recipient: { unread: number } }).as_recipient.unread).toBe(1);

    const { data: msgs } = await c.client.from("messages").select("*").eq("assignment_id", threadId);
    expect(msgs).toHaveLength(1);
    expect(msgs![0].sender_side).toBe("santa");
    expect(JSON.stringify(msgs)).not.toContain(santa.id);

    const reply = await c.client.rpc("send_message", { p_group_id: groupId, p_as: "recipient", p_body: "Зелёный 🙂" });
    expect(reply.error).toBeNull();
    expect((await santa.client.from("messages").select("*").eq("assignment_id", threadId)).data).toHaveLength(2);

    // the recipient's notification does not name the Santa
    const { data: notes } = await c.client.from("notifications").select("*").eq("type", "new_message");
    expect(notes).toHaveLength(1);
    expect((notes![0].data as { chat: string }).chat).toBe("santa");
    expect(JSON.stringify(notes)).not.toContain(santa.name);

    // third parties see nothing of this thread and cannot inject messages
    for (const u of all.filter((x) => x.id !== c.id && x.id !== santa.id)) {
      expect((await u.client.from("messages").select("*").eq("assignment_id", threadId)).data).toHaveLength(0);
      const inject = await u.client.from("messages").insert({ assignment_id: threadId, sender_side: "santa", body: "fake" });
      expect(inject.error).not.toBeNull();
    }
  });

  it("protected columns and tables cannot be changed directly", async () => {
    const mine = (await b.client.from("assignments").select("*")).data![0];
    const upd = await b.client.from("assignments").update({ receiver_id: b.id }).eq("id", mine.id).select();
    expect(upd.error).not.toBeNull();

    const grp = await org.client.from("groups").update({ status: "open" }).eq("id", groupId).select();
    expect(grp.error).not.toBeNull();

    const note = (await b.client.from("notifications").select("id").limit(1)).data![0];
    const noteUpd = await b.client.from("notifications").update({ data: { hacked: true } }).eq("id", note.id).select();
    expect(noteUpd.error).not.toBeNull();
  });

  it("statuses work and the organizer only sees aggregated progress", async () => {
    const santa = all.find((u) => u.id === santaOf.get(d.id))!;
    expect((await santa.client.rpc("mark_gift_bought", { p_group_id: groupId, p_value: true })).error).toBeNull();
    expect((await d.client.rpc("mark_gift_received", { p_group_id: groupId, p_value: true })).error).toBeNull();

    const { data: progress } = await org.client.rpc("get_group_progress", { p_group_id: groupId });
    expect(progress).toMatchObject({ members: 4, pairs: 4, bought: 1, received: 1, revealed: 0 });
  });

  it("nobody can join after the draw", async () => {
    const { error } = await outsider.client.rpc("join_group", { p_code: code });
    expect(error?.message).toContain("group_closed");
  });

  it("revealing is possible only from the exchange date, and is opt-in", async () => {
    const santa = all.find((u) => u.id === santaOf.get(c.id))!;
    const early = await santa.client.rpc("reveal_myself", { p_group_id: groupId });
    expect(early.error?.message).toContain("too_early_to_reveal");

    await admin.from("groups").update({ exchange_date: isoDate(-1) }).eq("id", groupId);
    expect((await santa.client.rpc("reveal_myself", { p_group_id: groupId })).error).toBeNull();

    const { data: reveals } = await b.client.rpc("get_reveals", { p_group_id: groupId });
    expect(reveals).toEqual([expect.objectContaining({ giver_id: santa.id, receiver_id: c.id })]);

    const { data: exchange } = await c.client.rpc("get_my_exchange", { p_group_id: groupId });
    expect((exchange as { as_recipient: { santa_id: string } }).as_recipient.santa_id).toBe(santa.id);
  });

  it("when someone leaves after the draw, the chain is repaired (nobody is left without a gift)", async () => {
    const g = await createGroup(org, "Цепочка");
    for (const u of [b, c, d]) await u.client.rpc("join_group", { p_code: g.code });
    expect(await runDraw(g.id, { automatic: false })).toEqual({ ok: true });

    expect((await d.client.rpc("leave_group", { p_group_id: g.id })).error).toBeNull();
    const { data: pairs } = await admin.from("assignments").select("giver_id, receiver_id").eq("group_id", g.id);
    expect(
      validateAssignment(
        [org.id, b.id, c.id],
        [],
        pairs!.map((p) => ({ giver: p.giver_id, receiver: p.receiver_id })),
      ),
    ).toEqual([]);
  });

  it("chain repair respects exclusions by swapping with another pair", async () => {
    // craft: A → X → B → C → D → E → A, with A–B excluded; X leaves.
    // A → B is forbidden, so the repair must swap with another pair.
    const g = await createGroup(org, "Обмен");
    const extra = await Promise.all(["Икс", "Ерлан"].map((n, i) => makeUser(admin, n, 10 + i)));
    const [A, X, B, C, D, E] = [org, extra[0], b, c, d, extra[1]];
    for (const u of [X, B, C, D, E]) await u.client.rpc("join_group", { p_code: g.code });
    const [e1, e2] = [A.id, B.id].sort();
    await admin.from("exclusions").insert({ group_id: g.id, user_a: e1, user_b: e2 });
    const ring = [A, X, B, C, D, E];
    await admin.from("assignments").insert(
      ring.map((u, i) => ({ group_id: g.id, giver_id: u.id, receiver_id: ring[(i + 1) % ring.length].id })),
    );
    await admin.from("groups").update({ status: "drawn" }).eq("id", g.id);

    expect((await X.client.rpc("leave_group", { p_group_id: g.id })).error).toBeNull();

    const { data: pairs } = await admin.from("assignments").select("giver_id, receiver_id").eq("group_id", g.id);
    expect(
      validateAssignment(
        [A, B, C, D, E].map((u) => u.id),
        [[A.id, B.id]],
        pairs!.map((p) => ({ giver: p.giver_id, receiver: p.receiver_id })),
      ),
    ).toEqual([]);
    const { data: notes } = await A.client.from("notifications").select("type").eq("group_id", g.id);
    expect(notes!.map((n) => n.type)).toContain("recipient_changed");
  });

  it("an impossible draw gives a clear error", async () => {
    const g = await createGroup(org, "Невозможная");
    for (const u of [b, c]) await u.client.rpc("join_group", { p_code: g.code });
    const [x1, x2] = [b.id, c.id].sort();
    await org.client.from("exclusions").insert({ group_id: g.id, user_a: x1, user_b: x2 });
    expect(await runDraw(g.id, { automatic: false })).toMatchObject({ ok: false, error: "impossible" });

    const tooSmall = await createGroup(org, "Маленькая");
    await b.client.rpc("join_group", { p_code: tooSmall.code });
    expect(await runDraw(tooSmall.id, { automatic: false })).toMatchObject({
      ok: false,
      error: "not_enough_participants",
    });
  });

  it("account deletion hands the group over and removes personal data", async () => {
    const g = await createGroup(outsider, "Группа посторонних");
    await b.client.rpc("join_group", { p_code: g.code });

    expect((await admin.rpc("prepare_account_deletion", { p_user_id: outsider.id })).error).toBeNull();
    await pg.query(`delete from better_auth."user" where id = $1`, [outsider.id]);

    expect((await admin.from("profiles").select("*").eq("id", outsider.id)).data).toHaveLength(0);
    const { data: members } = await admin.from("group_members").select("user_id, role").eq("group_id", g.id);
    expect(members).toEqual([{ user_id: b.id, role: "organizer" }]);

    // end users cannot call the service-only function
    const { error } = await b.client.rpc("prepare_account_deletion", { p_user_id: c.id });
    expect(error).not.toBeNull();
  });
});

describe.skipIf(!enabled)("bonus features: thanks, delivery, joint gifts, corporate invites", () => {
  let admin: Client;
  let org: User, b: User, c: User, d: User, e: User, outsider: User;
  let all: User[];
  let groupId: string;
  let code: string;
  let eEmail: string;
  const santaOf = new Map<string, string>();
  const santa = (u: User) => all.find((x) => x.id === santaOf.get(u.id))!;
  const PHOTO = new Blob([new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80])], { type: "image/webp" });

  beforeAll(async () => {
    pg = new PgClient({ connectionString: ADMIN_DB });
    await pg.connect();
    admin = adminClient();
    [org, b, c, d, e, outsider] = await Promise.all(
      ["Орг", "Бота", "Сая", "Дамир", "Ержан", "Чужой"].map((n, i) => makeUser(admin, n, 20 + i)),
    );
    all = [org, b, c, d, e];
    eEmail = `santa-test-${runId}-24@example.com`;
    ({ id: groupId, code } = await createGroup(org, "Корпоратив"));
    for (const u of [b, c, d]) expect((await u.client.rpc("join_group", { p_code: code })).error).toBeNull();
  });

  afterAll(async () => {
    if (!admin) return;
    const { data: pairs } = await admin.from("assignments").select("id").eq("group_id", groupId);
    for (const p of pairs ?? []) {
      const { data: files } = await admin.storage.from("gift-photos").list(p.id);
      if (files?.length) await admin.storage.from("gift-photos").remove(files.map((f) => `${p.id}/${f.name}`));
    }
    for (const id of createdGroups) await admin.from("groups").delete().eq("id", id);
    if (createdUsers.length) await pg.query(`delete from better_auth."user" where id = any($1::uuid[])`, [createdUsers]);
    await pg.end();
  });

  it("CSV invites: only the organizer imports, reads and mails them", async () => {
    const rows = [
      { email: ` ${eEmail.toUpperCase()} `, name: "Ержан", team: "IT" },
      { email: "new.person@example.com", name: "Новый", team: "Sales" },
      { email: `santa-test-${runId}-21@example.com`, team: "Sales" }, // b is already a member
      { email: "not-an-email" },
    ];
    expect((await b.client.rpc("import_invites", { p_group_id: groupId, p_rows: rows })).error?.message).toContain(
      "not_organizer",
    );
    const { data, error } = await org.client.rpc("import_invites", { p_group_id: groupId, p_rows: rows });
    expect(error).toBeNull();
    expect(data).toEqual({ added: 2, updated: 0, members: 1, invalid: 1 });

    // existing member got their department
    const { data: bRow } = await org.client.from("group_members").select("team").eq("group_id", groupId).eq("user_id", b.id).single();
    expect(bRow!.team).toBe("Sales");

    // e-mails on the list are the organizer's only
    expect((await org.client.from("group_invites").select("email").eq("group_id", groupId)).data).toHaveLength(2);
    for (const u of [b, c, outsider]) {
      expect((await u.client.from("group_invites").select("*").eq("group_id", groupId)).data ?? []).toHaveLength(0);
    }
    const forged = await org.client.from("group_invites").insert({ group_id: groupId, email: "x@example.com" });
    expect(forged.error).not.toBeNull();

    expect((await b.client.rpc("claim_invites_to_send", { p_group_id: groupId })).error).not.toBeNull();
    const first = await org.client.rpc("claim_invites_to_send", { p_group_id: groupId });
    expect(first.error).toBeNull();
    expect(first.data).toHaveLength(2);
    // throttled: the same people are not mailed again right away
    expect((await org.client.rpc("claim_invites_to_send", { p_group_id: groupId })).data).toHaveLength(0);
  });

  it("joining by an invited e-mail copies the department and accepts the invite", async () => {
    expect((await e.client.rpc("join_group", { p_code: code })).error).toBeNull();
    const { data: row } = await org.client.from("group_members").select("team").eq("group_id", groupId).eq("user_id", e.id).single();
    expect(row!.team).toBe("IT");
    const { data: inv } = await org.client.from("group_invites").select("accepted_at, user_id").eq("email", eEmail).single();
    expect(inv!.accepted_at).not.toBeNull();
    expect(inv!.user_id).toBe(e.id);
  });

  it("departments: only the organizer sets them, and colleagues get excluded from each other", async () => {
    expect((await b.client.rpc("set_member_team", { p_group_id: groupId, p_user_id: c.id, p_team: "Sales" })).error).not.toBeNull();
    expect((await org.client.rpc("set_member_team", { p_group_id: groupId, p_user_id: c.id, p_team: "Sales" })).error).toBeNull();
    expect((await b.client.rpc("exclude_within_teams", { p_group_id: groupId })).error).not.toBeNull();

    const { data: added } = await org.client.rpc("exclude_within_teams", { p_group_id: groupId });
    expect(added).toBe(1); // Бота–Сая; Ержан is alone in IT
    expect((await org.client.rpc("exclude_within_teams", { p_group_id: groupId })).data).toBe(0);

    expect(await runDraw(groupId, { automatic: false })).toEqual({ ok: true });
    const { data: pairs } = await admin.from("assignments").select("giver_id, receiver_id").eq("group_id", groupId);
    for (const p of pairs!) santaOf.set(p.receiver_id, p.giver_id);
    expect(santaOf.get(b.id)).not.toBe(c.id);
    expect(santaOf.get(c.id)).not.toBe(b.id);

    // the list is closed after the draw
    const late = await org.client.rpc("import_invites", { p_group_id: groupId, p_rows: [{ email: "late@example.com" }] });
    expect(late.error?.message).toContain("group_closed");
  });

  it("delivery preferences are visible to the owner and their Santa only", async () => {
    const ins = await c.client.from("delivery_preferences").insert({ group_id: groupId, user_id: c.id, method: "pickup_point", details: "Абая, 10" });
    expect(ins.error).toBeNull();
    const forged = await b.client.from("delivery_preferences").insert({ group_id: groupId, user_id: d.id, method: "address" });
    expect(forged.error).not.toBeNull();

    for (const u of all) {
      const rows = (await u.client.from("delivery_preferences").select("*").eq("user_id", c.id)).data ?? [];
      const allowed = u.id === c.id || santaOf.get(c.id) === u.id;
      expect(rows.length, u.name).toBe(allowed ? 1 : 0);
    }
  });

  it("anonymous delivery: the recipient gets a note and a code, never the Santa's name", async () => {
    const s = santa(c);
    expect((await s.client.rpc("mark_gift_sent", { p_group_id: groupId, p_sent: true, p_note: "На ресепшене" })).error).toBeNull();

    const { data: exchange } = await c.client.rpc("get_my_exchange", { p_group_id: groupId });
    const mine = (exchange as { as_recipient: Record<string, unknown> }).as_recipient;
    expect(mine.delivery_note).toBe("На ресепшене");
    expect(mine.pickup_code).toMatch(/^\d{4}$/);
    expect(mine.gift_bought).toBe(true);
    expect(JSON.stringify(mine)).not.toContain(s.id);

    const { data: notes } = await c.client.from("notifications").select("*").eq("type", "gift_sent");
    expect(notes).toHaveLength(1);
    expect(JSON.stringify(notes)).not.toContain(s.id);
    expect(JSON.stringify(notes)).not.toContain(s.name);

    // the code cannot be forged directly
    const forge = await s.client.from("assignments").update({ pickup_code: "0000" }).eq("receiver_id", c.id).select();
    expect(forge.error).not.toBeNull();
  });

  it("thanks + photo: only the recipient uploads; Santa sees it; the group only after the reveal", async () => {
    const s = santa(c);
    const other = all.find((u) => u.id !== c.id && u.id !== s.id)!;
    const { data: exchange } = await c.client.rpc("get_my_exchange", { p_group_id: groupId });
    const folder = (exchange as { as_recipient: { thread_id: string } }).as_recipient.thread_id;
    const path = `${folder}/${crypto.randomUUID()}.webp`;
    const photos = (u: User) => u.client.storage.from("gift-photos");

    expect((await photos(s).upload(`${folder}/santa.webp`, PHOTO, { contentType: "image/webp" })).error).not.toBeNull();
    expect((await photos(other).upload(`${folder}/other.webp`, PHOTO, { contentType: "image/webp" })).error).not.toBeNull();
    expect((await photos(c).upload(path, PHOTO, { contentType: "image/webp" })).error).toBeNull();

    // a path outside the pair's folder is refused
    const elsewhere = await c.client.rpc("send_thanks", { p_group_id: groupId, p_message: "x", p_photo_path: `${crypto.randomUUID()}/a.webp` });
    expect(elsewhere.error?.message).toContain("invalid_thanks");
    expect((await c.client.rpc("send_thanks", { p_group_id: groupId, p_message: " ", p_photo_path: "" })).error?.message).toContain(
      "invalid_thanks",
    );
    expect((await c.client.rpc("send_thanks", { p_group_id: groupId, p_message: "Спасибо!", p_photo_path: path })).error).toBeNull();

    const { data: santaView } = await s.client.rpc("get_my_exchange", { p_group_id: groupId });
    expect((santaView as { as_santa: Record<string, unknown> }).as_santa).toMatchObject({ thanks_message: "Спасибо!", gift_photo_path: path });
    expect((await s.client.from("notifications").select("type").eq("type", "thanks_received")).data).toHaveLength(1);

    expect((await photos(s).download(path)).error).toBeNull();
    expect((await photos(other).download(path)).error).not.toBeNull();
    expect((await photos(outsider).download(path)).error).not.toBeNull();

    await admin.from("groups").update({ exchange_date: isoDate(-1) }).eq("id", groupId);
    expect((await s.client.rpc("reveal_myself", { p_group_id: groupId })).error).toBeNull();
    expect((await photos(other).download(path)).error).toBeNull();
    expect((await photos(outsider).download(path)).error).not.toBeNull();
    const { data: wall } = await other.client.rpc("get_reveals", { p_group_id: groupId });
    expect(wall).toEqual([expect.objectContaining({ receiver_id: c.id, thanks_message: "Спасибо!", gift_photo_path: path })]);
  });

  it("joint gifts are invisible to the person they are for", async () => {
    const forSelf = await b.client.rpc("create_joint_gift", { p_group_id: groupId, p_title: "Мне", p_for_user_id: b.id });
    expect(forSelf.error).not.toBeNull();
    const direct = await b.client.from("joint_gifts").insert({ group_id: groupId, title: "Обход" });
    expect(direct.error).not.toBeNull();

    const { data: giftId, error } = await b.client.rpc("create_joint_gift", {
      p_group_id: groupId,
      p_title: "Наушники для Дамира",
      p_target_amount: 30000,
      p_for_user_id: d.id,
    });
    expect(error).toBeNull();

    expect((await d.client.from("joint_gifts").select("*").eq("group_id", groupId)).data).toHaveLength(0);
    expect((await outsider.client.from("joint_gifts").select("*").eq("group_id", groupId)).data).toHaveLength(0);
    for (const u of [org, b, c, e]) {
      expect((await u.client.from("joint_gifts").select("*").eq("id", giftId!)).data, u.name).toHaveLength(1);
    }
    const notified = async (u: User) =>
      ((await u.client.from("notifications").select("type").eq("type", "joint_gift_created").eq("group_id", groupId)).data ?? []).length;
    expect(await notified(c)).toBe(1);
    expect(await notified(d)).toBe(0);
    expect(await notified(b)).toBe(0);

    // the beneficiary cannot chip in or peek at contributions
    expect((await d.client.from("joint_gift_contributions").insert({ gift_id: giftId!, user_id: d.id, amount: 1 })).error).not.toBeNull();
    expect((await c.client.from("joint_gift_contributions").insert({ gift_id: giftId!, user_id: c.id, amount: 5000 })).error).toBeNull();
    expect((await c.client.from("joint_gift_contributions").insert({ gift_id: giftId!, user_id: e.id, amount: 5000 })).error).not.toBeNull();
    expect((await d.client.from("joint_gift_contributions").select("*").eq("gift_id", giftId!)).data).toHaveLength(0);
    expect((await e.client.from("joint_gift_contributions").select("*").eq("gift_id", giftId!)).data).toHaveLength(1);

    // only the pool's creator confirms payments
    const fakePaid = await c.client.rpc("set_contribution_paid", { p_gift_id: giftId!, p_user_id: c.id, p_paid: true });
    expect(fakePaid.error?.message).toContain("not_organizer");
    expect((await b.client.rpc("set_contribution_paid", { p_gift_id: giftId!, p_user_id: c.id, p_paid: true })).error).toBeNull();
    const selfPaid = await c.client.from("joint_gift_contributions").update({ paid_at: new Date().toISOString() }).eq("gift_id", giftId!).select();
    expect(selfPaid.error).not.toBeNull();

    // a closed pool takes no new money; only the creator can close it
    expect((await c.client.from("joint_gifts").update({ closed_at: new Date().toISOString() }).eq("id", giftId!).select()).data ?? []).toHaveLength(0);
    expect((await b.client.from("joint_gifts").update({ closed_at: new Date().toISOString() }).eq("id", giftId!)).error).toBeNull();
    expect((await e.client.from("joint_gift_contributions").insert({ gift_id: giftId!, user_id: e.id, amount: 100 })).error).not.toBeNull();
  });

  it("expired delivery details and invites are purged; users cannot trigger it", async () => {
    expect((await b.client.rpc("purge_expired_personal_data")).error).not.toBeNull();

    await admin.from("groups").update({ exchange_date: isoDate(-8) }).eq("id", groupId);
    const first = await admin.rpc("purge_expired_personal_data");
    expect(first.error).toBeNull();
    expect((first.data as { delivery: number }).delivery).toBeGreaterThanOrEqual(1);
    expect((await admin.from("delivery_preferences").select("*").eq("group_id", groupId)).data).toHaveLength(0);
    const { data: pair } = await admin.from("assignments").select("delivery_note, pickup_code").eq("receiver_id", c.id).eq("group_id", groupId).single();
    expect(pair).toEqual({ delivery_note: null, pickup_code: null });
    expect((await admin.from("group_invites").select("id").eq("group_id", groupId)).data).toHaveLength(2);

    await admin.from("groups").update({ exchange_date: isoDate(-31) }).eq("id", groupId);
    await admin.rpc("purge_expired_personal_data");
    expect((await admin.from("group_invites").select("id").eq("group_id", groupId)).data).toHaveLength(0);
  });
});
