/**
 * RLS for marketplace products, against a real local Supabase: the catalog is
 * readable by members and written only by the server; products a Santa sets
 * aside belong to that Santa alone, for their current recipient only.
 *
 *   npx supabase start && npm run test:db
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runDraw } from "@/lib/draw/run";
import { adminClient, cleanup, enabled, makeUser, type Client, type User } from "./helpers";

const product = {
  key: "wb:418367097",
  marketplace: "wb",
  external_id: "418367097",
  title: "Наушники беспроводные",
  price: 1290,
  currency: "RUB",
  rating: 4.3,
  reviews: 96716,
  image_url: "https://basket-26.wbbasket.ru/vol4183/part418367/418367097/images/big/1.webp",
  url: "https://global.wildberries.ru/catalog/418367097/detail.aspx",
};

describe.skipIf(!enabled)("marketplace products — RLS", () => {
  let admin: Client;
  let users: User[];
  let outsider: User;
  let groupId: string;
  const santaOf = new Map<string, string>();
  const byId = new Map<string, User>();

  beforeAll(async () => {
    admin = adminClient();
    const make = (i: number) => makeUser(`Покупатель ${i}`, 300 + i);
    users = await Promise.all([0, 1, 2].map(make));
    outsider = await make(9);
    for (const u of users) byId.set(u.id, u);

    const { data: gid, error } = await users[0].client.rpc("create_group", {
      p_name: "Товары 2027",
      p_budget: 20000,
      p_currency: "KZT",
      p_draw_at: new Date(Date.now() + 86_400_000).toISOString(),
      p_exchange_date: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10),
      p_timezone: "Asia/Almaty",
    });
    if (error) throw error;
    groupId = gid;
    const { data: g } = await users[0].client.from("groups").select("invite_code").eq("id", gid).single();
    for (const u of users.slice(1)) expect((await u.client.rpc("join_group", { p_code: g!.invite_code })).error).toBeNull();
    expect(await runDraw(groupId, { automatic: false })).toEqual({ ok: true });
    const { data: pairs } = await admin.from("assignments").select("giver_id, receiver_id").eq("group_id", groupId);
    for (const p of pairs!) santaOf.set(p.receiver_id, p.giver_id);
    expect((await admin.from("marketplace_products").upsert(product)).error).toBeNull();
  });

  afterAll(async () => {
    if (!admin) return;
    await admin.from("groups").delete().eq("id", groupId);
    await admin.from("marketplace_products").delete().eq("key", product.key);
    await admin.from("product_queries").delete().eq("query", "тест-наушники");
    await cleanup();
  });

  it("members read the catalog but cannot write it or the query cache", async () => {
    const [a] = users;
    expect((await a.client.from("marketplace_products").select("key").eq("key", product.key)).data).toHaveLength(1);
    expect((await a.client.from("marketplace_products").insert({ ...product, key: "wb:1", external_id: "1" })).error).not.toBeNull();
    expect((await a.client.from("product_queries").select("*")).data ?? []).toHaveLength(0);
    expect((await a.client.rpc("claim_product_query", { p_query: "x", p_marketplace: "wb" })).error).not.toBeNull();
  });

  it("one paid run per query: a second claim waits while the first runs", async () => {
    const claim = () => admin.rpc("claim_product_query", { p_query: "тест-наушники", p_marketplace: "wb" });
    expect((await claim()).data).toBe(true);
    expect((await claim()).data).toBe(false);
  });

  it("the catalog refuses images outside the marketplace CDNs", async () => {
    const bad = { ...product, key: "wb:2", external_id: "2", image_url: "https://tracker.example/pixel.gif" };
    expect((await admin.from("marketplace_products").insert(bad)).error).not.toBeNull();
  });

  it("saved products belong to the Santa alone and only for their own recipient", async () => {
    const recipient = users[0];
    const santa = byId.get(santaOf.get(recipient.id)!)!;
    const row = { group_id: groupId, giver_id: santa.id, receiver_id: recipient.id, product_key: product.key };
    expect((await santa.client.from("santa_product_saves").insert(row)).error).toBeNull();

    // nobody else can save for this recipient or pretend to be the Santa
    const other = users.find((u) => u.id !== santa.id && u.id !== recipient.id)!;
    expect((await other.client.from("santa_product_saves").insert({ ...row, giver_id: other.id })).error).not.toBeNull();
    expect((await other.client.from("santa_product_saves").insert(row)).error).not.toBeNull();

    // the recipient, the others and outsiders never see them
    expect((await santa.client.from("santa_product_saves").select("product_key")).data).toHaveLength(1);
    for (const u of [...users.filter((u) => u.id !== santa.id), outsider]) {
      expect((await u.client.from("santa_product_saves").select("*")).data ?? []).toHaveLength(0);
    }
  });

  it("product_search takes an AI slot like the other paid calls", async () => {
    const [a] = users;
    expect((await a.client.rpc("take_ai_slot", { p_kind: "product_search" })).data).toBe(true);
  });
});
