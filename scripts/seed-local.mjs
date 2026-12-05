// Seeds the LOCAL stack with 3 users and a drawn group for the browser check.
// Needs the dev server against local Supabase running (scripts/dev-local.ps1) and the local env in the shell:
// NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY, SUPABASE_JWT_SECRET, ADMIN_DATABASE_URL.
import { createClient } from "@supabase/supabase-js";
import { SignJWT } from "jose";
import pg from "pg";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL, KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SECRET = process.env.SUPABASE_SECRET_KEY;
const APP = process.env.APP_URL ?? "http://localhost:3100";
if (!URL.includes("127.0.0.1") && !URL.includes("localhost")) throw new Error("refusing: not a local stack");
if (!process.env.ADMIN_DATABASE_URL?.includes("127.0.0.1")) throw new Error("refusing: ADMIN_DATABASE_URL is not local");

const db = new pg.Client({ connectionString: process.env.ADMIN_DATABASE_URL });
await db.connect();
const admin = createClient(URL, SECRET, { auth: { persistSession: false } });
const password = "Passw0rd-santa";
const names = ["Айгерим", "Тимур", "Дана"];
const users = [];
for (const [i, name] of names.entries()) {
  const email = `santa${i + 1}@example.test`;
  // Better Auth owns users: sign up through the app so the password hash is right
  await fetch(`${APP}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: APP },
    body: JSON.stringify({ email, password, name }),
  });
  const { rows } = await db.query(`update better_auth."user" set "emailVerified" = true where email = $1 returning id`, [email]);
  if (!rows[0]) throw new Error(`sign-up failed for ${email}: is the dev server running at ${APP}?`);
  const token = await new SignJWT({ role: "authenticated" }).setProtectedHeader({ alg: "HS256", typ: "JWT" }).setSubject(rows[0].id)
    .setAudience("authenticated").setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(process.env.SUPABASE_JWT_SECRET));
  users.push({ id: rows[0].id, email, client: createClient(URL, KEY, { accessToken: async () => token, auth: { persistSession: false } }) });
}
await db.end();
const { data: gid, error } = await users[0].client.rpc("create_group", {
  p_name: "Офис Алматы", p_budget: 20000, p_currency: "KZT",
  p_draw_at: new Date(Date.now() + 3600_000).toISOString(),
  p_exchange_date: new Date(Date.now() + 10 * 86400_000).toISOString().slice(0, 10), p_timezone: "Asia/Almaty",
});
if (error) throw error;
const { data: g } = await users[0].client.from("groups").select("invite_code").eq("id", gid).single();
for (const u of users.slice(1)) await u.client.rpc("join_group", { p_code: g.invite_code });
await users[0].client.from("wishlists").update({ interests: "кофе, настольные игры, походы в горы" }).eq("group_id", gid).eq("user_id", users[0].id);
await users[0].client.from("wishlist_items").insert({ group_id: gid, user_id: users[0].id, title: "Термокружка", position: 0 });
await admin.from("groups").update({ draw_at: new Date(Date.now() - 60_000).toISOString() }).eq("id", gid);
console.log(JSON.stringify({ groupId: gid, users: users.map((u) => ({ id: u.id, email: u.email })) }));
