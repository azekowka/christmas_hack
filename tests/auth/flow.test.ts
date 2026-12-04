/**
 * Better Auth against a real Postgres that has the migrations applied
 * (the `better_auth` schema + profile trigger). No Supabase API needed.
 *
 *   DATABASE_URL=postgresql://better_auth_app:...@localhost:5432/postgres \
 *   ADMIN_DATABASE_URL=postgresql://postgres:...@localhost:5432/postgres npm run test:auth
 */
import { createHash, createHmac, randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

type TelegramApi = { signInWithTelegram: (o: { body: Record<string, string | number> }) => Promise<unknown> };
const run = process.env.RUN_AUTH_TESTS === "1" ? describe : describe.skip;

run("Better Auth flows", () => {
  const BOT_TOKEN = "123456:TEST-TOKEN";
  let auth: typeof import("@/lib/auth/server").auth;
  let admin: Client;
  const created: string[] = [];

  beforeAll(async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-test-secret-test-secret-123");
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.stubEnv("TELEGRAM_BOT_TOKEN", BOT_TOKEN);
    vi.stubEnv("NEXT_PUBLIC_TELEGRAM_BOT_USERNAME", "test_bot");
    vi.stubEnv("TELEGRAM_GATEWAY_MODE", "console");
    vi.stubEnv("SUPABASE_JWT_SECRET", "x".repeat(40));
    admin = new Client({ connectionString: process.env.ADMIN_DATABASE_URL });
    await admin.connect();
    ({ auth } = await import("@/lib/auth/server"));
  });

  afterAll(async () => {
    if (created.length) await admin.query(`delete from better_auth."user" where id = any($1::uuid[])`, [created]);
    await admin.end();
  });

  const profile = async (id: string) =>
    (await admin.query("select display_name, locale from public.profiles where id = $1", [id])).rows[0];

  it("signs up with e-mail + password and creates the profile", async () => {
    const email = `a-${randomUUID()}@example.kz`;
    const res = await auth.api.signUpEmail({
      body: { name: "Аружан", email, password: "Secret123", locale: "kk" } as never,
    });
    created.push(res.user.id);
    expect(res.user.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(await profile(res.user.id)).toEqual({ display_name: "Аружан", locale: "kk" });

    const signIn = await auth.api.signInEmail({ body: { email, password: "Secret123" } });
    expect(signIn.user.id).toBe(res.user.id);
    await expect(auth.api.signInEmail({ body: { email, password: "wrong-pass-1" } })).rejects.toMatchObject({
      statusCode: 401,
    });
  });

  it("signs in with a phone number: code → user with placeholder e-mail → profile 'Санта'", async () => {
    const phone = `+7701${Math.floor(1000000 + Math.random() * 8999999)}`;
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await auth.api.sendPhoneNumberOTP({ body: { phoneNumber: phone } });
    const code = String(info.mock.calls.flat().join(" ").match(/code for \S+: (\d{6})/)?.[1]);
    info.mockRestore();
    expect(code).toMatch(/^\d{6}$/);

    await expect(auth.api.verifyPhoneNumber({ body: { phoneNumber: phone, code: "000000" } })).rejects.toMatchObject({
      statusCode: 400,
    });
    const res = await auth.api.verifyPhoneNumber({ body: { phoneNumber: phone, code } });
    expect(res.user).toBeTruthy();
    created.push(res.user!.id);
    expect(res.user!.email.endsWith(".invalid")).toBe(true);
    expect(await profile(res.user!.id)).toEqual({ display_name: "Санта", locale: "ru" });
  });

  it("signs in with Telegram (signed widget data) and rejects tampered data", async () => {
    const data: Record<string, string | number> = {
      id: Math.floor(100000000 + Math.random() * 800000000),
      first_name: "Данияр",
      username: `dan_${Date.now()}`,
      auth_date: Math.floor(Date.now() / 1000),
    };
    const check = Object.keys(data)
      .sort()
      .map((k) => `${k}=${data[k]}`)
      .join("\n");
    const secret = createHash("sha256").update(BOT_TOKEN).digest();
    const hash = createHmac("sha256", secret).update(check).digest("hex");

    const res = await (auth.api as unknown as TelegramApi).signInWithTelegram({ body: { ...data, hash } });
    const user = (res as { user: { id: string } }).user;
    created.push(user.id);
    expect((await profile(user.id)).display_name).toBe("Данияр");

    await expect(
      (auth.api as unknown as TelegramApi).signInWithTelegram({ body: { ...data, first_name: "Evil", hash } }),
    ).rejects.toBeTruthy();
  });

  it("keeps better_auth tables away from anon / authenticated", async () => {
    const { rows } = await admin.query(
      `select has_schema_privilege('anon','better_auth','usage') a, has_schema_privilege('authenticated','better_auth','usage') b`,
    );
    expect(rows[0]).toEqual({ a: false, b: false });
  });
});
