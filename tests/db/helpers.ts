// Shared setup for the grinch / proof DB tests: users live in Better Auth, the API sees them via a minted JWT.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Client as PgClient } from "pg";
import type { Database } from "@/lib/database.types";
import { mintSupabaseToken } from "@/lib/supabase/token";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* env may come from the shell */
}

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SECRET = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
const ADMIN_DB = process.env.ADMIN_DATABASE_URL;
export const enabled =
  process.env.RUN_DB_TESTS === "1" && !!URL && !!KEY && !!SECRET && !!ADMIN_DB && !!process.env.SUPABASE_JWT_SECRET;

export type Client = SupabaseClient<Database>;
export type User = { id: string; name: string; client: Client };

const runId = Date.now();
const createdUsers: string[] = [];
const createdGroups: string[] = [];
let pg: PgClient | undefined;
let connecting: Promise<unknown> | undefined;

export function adminClient(): Client {
  return createClient<Database>(URL!, SECRET!, { auth: { persistSession: false } });
}

export async function makeUser(name: string, i: number): Promise<User> {
  if (!pg) {
    pg = new PgClient({ connectionString: ADMIN_DB });
    connecting = pg.connect();
  }
  await connecting;
  const { rows } = await pg.query<{ id: string }>(
    `insert into better_auth."user" (name, email, "emailVerified") values ($1, $2, true) returning id`,
    [name, `santa-x-${runId}-${i}@example.com`],
  );
  const id = rows[0].id;
  createdUsers.push(id);
  const { token } = await mintSupabaseToken(id, 3600);
  const client = createClient<Database>(URL!, KEY!, { accessToken: async () => token, auth: { persistSession: false } });
  return { id, name, client };
}

export async function createGroup(owner: User, name: string) {
  const { data, error } = await owner.client.rpc("create_group", {
    p_name: name,
    p_budget: 5000,
    p_currency: "KZT",
    p_draw_at: new Date(Date.now() + 86_400_000).toISOString(),
    p_exchange_date: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10),
    p_timezone: "Asia/Almaty",
  });
  if (error) throw error;
  createdGroups.push(data);
  const { data: g } = await owner.client.from("groups").select("invite_code").eq("id", data).single();
  return { id: data, code: g!.invite_code };
}

export async function cleanup() {
  const admin = adminClient();
  for (const id of createdGroups) await admin.from("groups").delete().eq("id", id);
  if (pg && createdUsers.length) await pg.query(`delete from better_auth."user" where id = any($1::uuid[])`, [createdUsers]);
  await pg?.end();
  pg = undefined;
}
