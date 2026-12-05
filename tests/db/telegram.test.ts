import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, cleanup, createGroup, enabled, makeUser, type User } from "./helpers";
import { Client as PgClient } from "pg";

// Telegram chats are server-only; the queue hands out the chat next to the e-mail.
describe.skipIf(!enabled)("telegram bot chats and the notification queue", () => {
  let pg: PgClient;
  let a: User;
  let b: User;
  const tgA = String(7_000_000_000 + (Date.now() % 1_000_000));

  beforeAll(async () => {
    pg = new PgClient({ connectionString: process.env.ADMIN_DATABASE_URL });
    await pg.connect();
    [a, b] = await Promise.all([makeUser("Телеграм", 301), makeUser("Почта", 302)]);
    // a: Telegram-only account (placeholder e-mail) with the bot started
    await pg.query(`update better_auth."user" set email = $2, "emailVerified" = false, "telegramId" = $3 where id = $1`, [a.id, `tg-${tgA}@telegram.invalid`, tgA]);
    await pg.query(`delete from public.notifications where user_id = any($1)`, [[a.id, b.id]]);
  });
  afterAll(async () => {
    await pg?.query(`delete from public.telegram_chats where telegram_id = $1`, [tgA]);
    await pg?.end();
    await cleanup();
  });

  it("users cannot read or write telegram_chats", async () => {
    expect((await a.client.from("telegram_chats").insert({ telegram_id: tgA, chat_id: 1 })).error).not.toBeNull();
    expect((await a.client.from("telegram_chats").select("*")).data ?? []).toHaveLength(0);
    expect((await a.client.rpc("telegram_user", { p_telegram_id: tgA })).error).not.toBeNull();
  });

  it("the queue gives Telegram-only users their chat, e-mail users their e-mail", async () => {
    const admin = adminClient();
    expect((await admin.from("telegram_chats").insert({ telegram_id: tgA, chat_id: Number(tgA) })).error).toBeNull();
    const { data: who } = await admin.rpc("telegram_user", { p_telegram_id: tgA }).single();
    expect(who?.user_id).toBe(a.id);

    const g = await createGroup(a, "Телеграм");
    expect((await b.client.rpc("join_group", { p_code: g.code })).error).toBeNull();
    for (const u of [a, b]) {
      await pg.query(
        `insert into public.notifications (user_id, group_id, type, data, email_pending) values ($1, $2, 'draw_done', '{}', true)`,
        [u.id, g.id],
      );
    }
    const { data: batch, error } = await admin.rpc("claim_email_batch", { p_limit: 200 });
    expect(error).toBeNull();
    const forA = batch!.filter((r) => r.user_id === a.id);
    const forB = batch!.filter((r) => r.user_id === b.id);
    expect(forA.length).toBeGreaterThan(0);
    expect(forB.length).toBeGreaterThan(0);
    for (const r of forA) expect([r.email, r.telegram_chat_id]).toEqual([null, Number(tgA)]);
    for (const r of forB) expect(r.telegram_chat_id).toBeNull();
    expect(forB[0].email).toMatch(/@example\.com$/);

    // /stop: the chat stays, notifications go quiet
    await admin.from("telegram_chats").update({ notifications: false }).eq("telegram_id", tgA);
  });
});
