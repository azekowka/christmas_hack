/**
 * RLS for the gift swipe and AI gift ideas, against a real local Supabase:
 * swipes are like a wishlist (owner + their Santa), idea runs belong to the
 * Santa alone, AI request logs are private.
 *
 *   npx supabase start && npm run test:db
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/database.types";
import { runDraw } from "@/lib/draw/run";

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
const enabled = process.env.RUN_DB_TESTS === "1" && isLocal && !!KEY && !!SECRET;

type Client = SupabaseClient<Database>;
type User = { id: string; client: Client };

const runId = Date.now();
const createdUsers: string[] = [];
const createdGroups: string[] = [];

const swipe = (groupId: string, userId: string, key: string, verdict: "like" | "superlike" | "dislike") => ({
  group_id: groupId,
  user_id: userId,
  card_key: key,
  source: "bank",
  title: `Подарок ${key}`,
  category: "tech",
  price_min: 10000,
  price_max: 20000,
  verdict,
});

describe.skipIf(!enabled)("gift swipe and AI ideas — RLS", () => {
  let admin: Client;
  let users: User[];
  let outsider: User;
  let groupId: string;
  const santaOf = new Map<string, string>();
  const byId = new Map<string, User>();

  beforeAll(async () => {
    admin = createClient<Database>(URL!, SECRET!, { auth: { persistSession: false } });
    const make = async (i: number): Promise<User> => {
      const email = `gift-test-${runId}-${i}@example.com`;
      const password = "Passw0rd-santa";
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { display_name: `Участник ${i}` },
      });
      if (error) throw error;
      createdUsers.push(data.user.id);
      const client = createClient<Database>(URL!, KEY!, { auth: { persistSession: false } });
      const { error: e2 } = await client.auth.signInWithPassword({ email, password });
      if (e2) throw e2;
      return { id: data.user.id, client };
    };
    users = await Promise.all([0, 1, 2, 3].map(make));
    outsider = await make(9);
    for (const u of users) byId.set(u.id, u);

    const { data: gid, error } = await users[0].client.rpc("create_group", {
      p_name: "Подарки 2027",
      p_budget: 20000,
      p_currency: "KZT",
      p_draw_at: new Date(Date.now() + 86_400_000).toISOString(),
      p_exchange_date: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10),
      p_timezone: "Asia/Almaty",
    });
    if (error) throw error;
    groupId = gid;
    createdGroups.push(gid);
    const { data: g } = await users[0].client.from("groups").select("invite_code").eq("id", gid).single();
    for (const u of users.slice(1)) expect((await u.client.rpc("join_group", { p_code: g!.invite_code })).error).toBeNull();
  });

  afterAll(async () => {
    if (!admin) return;
    for (const id of createdGroups) await admin.from("groups").delete().eq("id", id);
    for (const id of createdUsers) await admin.auth.admin.deleteUser(id);
  });

  it("members swipe for themselves only, and only in their own group", async () => {
    const [a, b] = users;
    expect((await a.client.from("gift_swipes").insert(swipe(groupId, a.id, "bank:earbuds", "superlike"))).error).toBeNull();
    expect((await a.client.from("gift_swipes").insert(swipe(groupId, a.id, "bank:candle", "dislike"))).error).toBeNull();
    // forging someone else's swipe or swiping in a foreign group fails
    expect((await a.client.from("gift_swipes").insert(swipe(groupId, b.id, "bank:x", "like"))).error).not.toBeNull();
    expect((await outsider.client.from("gift_swipes").insert(swipe(groupId, outsider.id, "bank:x", "like"))).error).not.toBeNull();
    // the same card cannot be stored twice
    expect((await a.client.from("gift_swipes").insert(swipe(groupId, a.id, "bank:earbuds", "like"))).error).not.toBeNull();
  });

  it("before the draw nobody else sees my swipes", async () => {
    const [a, ...others] = users;
    for (const u of [...others, outsider]) {
      const { data } = await u.client.from("gift_swipes").select("*").eq("user_id", a.id);
      expect(data ?? []).toHaveLength(0);
    }
    expect((await a.client.from("gift_swipes").select("*")).data).toHaveLength(2);
  });

  it("owner edits the note for the Santa; nobody else can", async () => {
    const [a, b] = users;
    const ok = await a.client.from("wishlists").update({ swipe_summary: "Люблю гаджеты" }).eq("group_id", groupId).eq("user_id", a.id).select();
    expect(ok.error).toBeNull();
    expect(ok.data).toHaveLength(1);
    const forged = await b.client.from("wishlists").update({ swipe_summary: "взлом" }).eq("group_id", groupId).eq("user_id", a.id).select();
    expect(forged.data ?? []).toHaveLength(0);
  });

  it("after the draw only my Santa reads my swipes and note", async () => {
    expect(await runDraw(groupId, { automatic: false })).toEqual({ ok: true });
    const { data: pairs } = await admin.from("assignments").select("giver_id, receiver_id").eq("group_id", groupId);
    for (const p of pairs!) santaOf.set(p.receiver_id, p.giver_id);

    const a = users[0];
    for (const u of users.slice(1)) {
      const swipes = (await u.client.from("gift_swipes").select("card_key").eq("user_id", a.id)).data ?? [];
      const note = (await u.client.from("wishlists").select("swipe_summary").eq("group_id", groupId).eq("user_id", a.id)).data ?? [];
      if (santaOf.get(a.id) === u.id) {
        expect(swipes).toHaveLength(2);
        expect(note[0]?.swipe_summary).toBe("Люблю гаджеты");
      } else {
        expect(swipes).toHaveLength(0);
        expect(note).toHaveLength(0);
      }
    }
  });

  it("gift ideas belong to the Santa alone and only for their own recipient", async () => {
    const a = users[0];
    const santa = byId.get(santaOf.get(a.id)!)!;
    const ideas = [{ title: "Наушники", why: "Любит музыку", priceMin: 12000, priceMax: 20000, searchQuery: "наушники", match: 90, basedOn: "swipes" }];

    const ok = await santa.client.from("gift_idea_runs").insert({ group_id: groupId, giver_id: santa.id, receiver_id: a.id, ideas });
    expect(ok.error).toBeNull();

    // someone who is not a's Santa cannot store ideas for a, nor pretend to be the Santa
    const other = users.find((u) => u.id !== santa.id && u.id !== a.id)!;
    expect((await other.client.from("gift_idea_runs").insert({ group_id: groupId, giver_id: other.id, receiver_id: a.id, ideas })).error).not.toBeNull();
    expect((await other.client.from("gift_idea_runs").insert({ group_id: groupId, giver_id: santa.id, receiver_id: a.id, ideas })).error).not.toBeNull();

    // the recipient, the organizer and everybody else never see them
    expect((await santa.client.from("gift_idea_runs").select("*")).data).toHaveLength(1);
    for (const u of [...users.filter((u) => u.id !== santa.id), outsider]) {
      expect((await u.client.from("gift_idea_runs").select("*")).data ?? []).toHaveLength(0);
    }
  });

  it("AI request logs are written only by take_ai_slot and are private", async () => {
    const [a, b] = users;
    // no direct writes: the limit cannot be dodged by skipping or wiping the log
    expect((await a.client.from("ai_requests").insert({ user_id: a.id, kind: "gift_ideas" })).error).not.toBeNull();
    expect((await a.client.rpc("take_ai_slot", { p_kind: "gift_ideas" })).data).toBe(true);
    await a.client.from("ai_requests").delete().eq("user_id", a.id);
    expect((await a.client.from("ai_requests").select("*")).data).toHaveLength(1);
    expect((await b.client.from("ai_requests").select("*")).data ?? []).toHaveLength(0);
    // unknown kinds and anonymous callers are refused
    expect((await a.client.rpc("take_ai_slot", { p_kind: "free_tokens" })).error).not.toBeNull();
    const anon = createClient<Database>(URL!, KEY!, { auth: { persistSession: false } });
    expect((await anon.rpc("take_ai_slot", { p_kind: "summary" })).error).not.toBeNull();
  });

  it("take_ai_slot holds the hourly limit even under parallel calls", async () => {
    const c = users[2];
    // summary: 10 per hour. 15 at once must give exactly 10 slots.
    const results = await Promise.all(
      Array.from({ length: 15 }, () => c.client.rpc("take_ai_slot", { p_kind: "summary" })),
    );
    expect(results.every((r) => r.error === null)).toBe(true);
    expect(results.filter((r) => r.data === true)).toHaveLength(10);
    expect((await c.client.rpc("take_ai_slot", { p_kind: "summary" })).data).toBe(false);
    // other kinds have their own budget
    expect((await c.client.rpc("take_ai_slot", { p_kind: "swipe_cards" })).data).toBe(true);
  });

  it("owner can delete their swipes; others cannot", async () => {
    const a = users[0];
    const santa = byId.get(santaOf.get(a.id)!)!;
    await santa.client.from("gift_swipes").delete().eq("user_id", a.id);
    expect((await admin.from("gift_swipes").select("id").eq("user_id", a.id)).data).toHaveLength(2);
    await a.client.from("gift_swipes").delete().eq("group_id", groupId).eq("user_id", a.id);
    expect((await admin.from("gift_swipes").select("id").eq("user_id", a.id)).data).toHaveLength(0);
  });
});
