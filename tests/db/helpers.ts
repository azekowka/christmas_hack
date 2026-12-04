import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* env may come from the shell */
}

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SECRET = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
export const enabled = process.env.RUN_DB_TESTS === "1" && !!URL && !!KEY && !!SECRET;

export type Client = SupabaseClient<Database>;
export type User = { id: string; name: string; client: Client };

const runId = Date.now();
export const createdUsers: string[] = [];
export const createdGroups: string[] = [];

export function anonClient(): Client {
  return createClient<Database>(URL!, KEY!, { auth: { persistSession: false } });
}

export function adminClient(): Client {
  return createClient<Database>(URL!, SECRET!, { auth: { persistSession: false } });
}

export async function makeUser(admin: Client, name: string, i: number): Promise<User> {
  const email = `santa-test-${runId}-${i}@example.com`;
  const password = "Passw0rd-santa";
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: name },
  });
  if (error) throw error;
  createdUsers.push(data.user.id);
  const client = anonClient();
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw signInError;
  return { id: data.user.id, name, client };
}

export function isoDate(daysFromNow: number) {
  const d = new Date(Date.now() + daysFromNow * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export async function createGroup(owner: User, name: string) {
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
