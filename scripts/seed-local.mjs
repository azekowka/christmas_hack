// Seeds the LOCAL Supabase stack with 3 users and a drawn group for the browser check.
import { createClient } from "@supabase/supabase-js";
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL, KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SECRET = process.env.SUPABASE_SECRET_KEY;
if (!URL.includes("127.0.0.1") && !URL.includes("localhost")) throw new Error("refusing: not a local stack");
const admin = createClient(URL, SECRET, { auth: { persistSession: false } });
const password = "Passw0rd-santa";
const names = ["Айгерим", "Тимур", "Дана"];
const users = [];
for (const [i, name] of names.entries()) {
  const email = `santa${i + 1}@example.test`;
  const list = await admin.auth.admin.listUsers();
  let u = list.data.users.find((x) => x.email === email);
  if (!u) u = (await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: name, locale: "ru" } })).data.user;
  const client = createClient(URL, KEY, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  users.push({ id: u.id, email, client });
}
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
