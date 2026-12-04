/**
 * Telegram tables against a real Supabase (local stack): Telegram ids stay
 * private, links are written only by the server, and an account created in
 * Telegram cannot remove its only way to sign in.
 *
 *   npx supabase start && npm run test:db
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/database.types";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* env may come from the shell */
}

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SECRET = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
const enabled = process.env.RUN_DB_TESTS === "1" && !!URL && !!KEY && !!SECRET;

type Client = SupabaseClient<Database>;
type User = { id: string; client: Client };

const runId = Date.now();
// unique per run, far from real ids
const tgId = (i: number) => 8_000_000_000_000 + (runId % 1_000_000_000) * 10 + i;
const createdUsers: string[] = [];
const createdGroups: string[] = [];

const anonClient = () => createClient<Database>(URL!, KEY!, { auth: { persistSession: false } });
const adminClient = () => createClient<Database>(URL!, SECRET!, { auth: { persistSession: false } });

async function makeUser(admin: Client, i: number, { telegramOnly = false } = {}): Promise<User> {
  const email = telegramOnly ? `tg${tgId(i)}@telegram.invalid` : `santa-tg-${runId}-${i}@example.com`;
  const password = `Passw0rd-${runId}-${i}`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: telegramOnly ? { telegram_only: true } : undefined,
    user_metadata: { display_name: `Telegram test ${i}` },
  });
  if (error) throw error;
  createdUsers.push(data.user.id);
  const client = anonClient();
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw signInError;
  return { id: data.user.id, client };
}

describe.skipIf(!enabled)("telegram accounts (RLS) — real API, real users", () => {
  let admin: Client;
  let a: User, b: User, tgOnly: User;

  beforeAll(async () => {
    admin = adminClient();
    [a, b, tgOnly] = await Promise.all([
      makeUser(admin, 1),
      makeUser(admin, 2),
      makeUser(admin, 3, { telegramOnly: true }),
    ]);

    // a and b are group mates: b may read a's profile, but not a's Telegram
    const { data: groupId, error } = await a.client.rpc("create_group", {
      p_name: "Telegram privacy",
      p_budget: 5000,
      p_currency: "KZT",
      p_draw_at: new Date(Date.now() + 86_400_000).toISOString(),
      p_exchange_date: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10),
      p_timezone: "Asia/Almaty",
    });
    if (error) throw error;
    createdGroups.push(groupId);
    const { data: g } = await a.client.from("groups").select("invite_code").eq("id", groupId).single();
    expect((await b.client.rpc("join_group", { p_code: g!.invite_code })).error).toBeNull();

    const { error: linkError } = await admin.from("telegram_accounts").insert([
      { user_id: a.id, telegram_user_id: tgId(1), telegram_chat_id: tgId(1), username: "santa_a" },
      { user_id: tgOnly.id, telegram_user_id: tgId(3), telegram_chat_id: tgId(3) },
    ]);
    if (linkError) throw linkError;
  });

  afterAll(async () => {
    if (!admin) return;
    for (const id of createdGroups) await admin.from("groups").delete().eq("id", id);
    for (const id of createdUsers) await admin.auth.admin.deleteUser(id);
  });

  const row = (userId: string) =>
    admin.from("telegram_accounts").select("telegram_user_id, telegram_chat_id, notifications").eq("user_id", userId);

  it("only the owner reads a Telegram link — not group mates, not visitors", async () => {
    const own = await a.client.from("telegram_accounts").select("telegram_user_id").eq("user_id", a.id);
    expect(own.data).toEqual([{ telegram_user_id: tgId(1) }]);

    expect((await b.client.from("profiles").select("id").eq("id", a.id)).data).toHaveLength(1);
    expect((await b.client.from("telegram_accounts").select("*").eq("user_id", a.id)).data ?? []).toEqual([]);
    expect((await b.client.from("telegram_accounts").select("*")).data ?? []).toEqual([]);
    expect((await anonClient().from("telegram_accounts").select("*")).data ?? []).toEqual([]);
  });

  it("users cannot link a Telegram account or redirect its chat themselves", async () => {
    const insert = await b.client
      .from("telegram_accounts")
      .insert({ user_id: b.id, telegram_user_id: tgId(2), telegram_chat_id: tgId(2) });
    expect(insert.error).not.toBeNull();

    const steal = await a.client.from("telegram_accounts").update({ telegram_user_id: tgId(9) }).eq("user_id", a.id);
    expect(steal.error).not.toBeNull();
    const chat = await a.client.from("telegram_accounts").update({ telegram_chat_id: tgId(9) }).eq("user_id", a.id);
    expect(chat.error).not.toBeNull();

    expect((await row(a.id)).data).toEqual([
      { telegram_user_id: tgId(1), telegram_chat_id: tgId(1), notifications: true },
    ]);
  });

  it("the owner can mute the bot; others cannot", async () => {
    await b.client.from("telegram_accounts").update({ notifications: false }).eq("user_id", a.id);
    expect((await row(a.id)).data?.[0]?.notifications).toBe(true);

    expect((await a.client.from("telegram_accounts").update({ notifications: false }).eq("user_id", a.id)).error).toBeNull();
    expect((await row(a.id)).data?.[0]?.notifications).toBe(false);
    await a.client.from("telegram_accounts").update({ notifications: true }).eq("user_id", a.id);
  });

  it("link tokens and the delivery queue are server-only", async () => {
    expect((await a.client.from("telegram_link_tokens").select("*")).data ?? []).toEqual([]);
    const forged = await a.client.from("telegram_link_tokens").insert({ token_hash: "a".repeat(64), user_id: a.id });
    expect(forged.error).not.toBeNull();
    expect((await a.client.rpc("claim_email_batch", { p_limit: 1 })).error).not.toBeNull();
  });

  it("an account created in Telegram cannot unlink its only login; others can unlink their own", async () => {
    await tgOnly.client.from("telegram_accounts").delete().eq("user_id", tgOnly.id);
    expect((await row(tgOnly.id)).data).toHaveLength(1);

    await b.client.from("telegram_accounts").delete().eq("user_id", a.id);
    expect((await row(a.id)).data).toHaveLength(1);

    expect((await a.client.from("telegram_accounts").delete().eq("user_id", a.id)).error).toBeNull();
    expect((await row(a.id)).data).toHaveLength(0);
  });
});
