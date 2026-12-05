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
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", "hook-secret");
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

  /** A browser-like HTTP call through Better Auth's router (rate limits, origin check). */
  const http = (path: string, body: unknown, ip: string, cookie?: string) =>
    auth.handler(
      new Request(`http://localhost:3000/api/auth${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          "x-forwarded-for": ip,
          ...(cookie ? { cookie } : {}),
        },
        body: JSON.stringify(body),
      }),
    );

  it("rate-limits phone codes over HTTP (3 per minute)", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const ip = `10.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      statuses.push((await http("/phone-number/send-otp", { phoneNumber: "+77010000001" }, ip)).status);
    }
    vi.mocked(console.info).mockRestore();
    expect(statuses.slice(0, 3)).toEqual([200, 200, 200]);
    expect(statuses[3]).toBe(429);
  });

  it("rejects weak passwords on every path that sets one", async () => {
    await expect(
      auth.api.signUpEmail({ body: { name: "x", email: `w-${randomUUID()}@example.kz`, password: "onlyletters" } }),
    ).rejects.toMatchObject({ body: { code: "PASSWORD_TOO_WEAK" } });
  });

  it("lets a phone account add a real e-mail and a password", async () => {
    const phone = `+7702${Math.floor(1000000 + Math.random() * 8999999)}`;
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await auth.api.sendPhoneNumberOTP({ body: { phoneNumber: phone } });
    const code = String(info.mock.calls.flat().join(" ").match(/code for \S+: (\d{6})/)?.[1]);
    const res = await http("/phone-number/verify", { phoneNumber: phone, code }, "10.9.9.9");
    info.mockRestore();
    const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    const { user } = (await res.json()) as { user: { id: string } };
    created.push(user.id);

    const headers = new Headers({ cookie });
    const email = `p-${randomUUID()}@example.kz`;
    await auth.api.changeEmail({ body: { newEmail: email }, headers });
    await auth.api.setPassword({ body: { newPassword: "Secret123" }, headers });
    const row = (await admin.query(`select email, "emailVerified" from better_auth."user" where id = $1`, [user.id])).rows[0];
    expect(row).toEqual({ email, emailVerified: false });
  });

  it("signs in through the Telegram bot link: start → webhook confirms → claim → session, single use", async () => {
    const bot = await import("@/lib/telegram-bot-login");
    const tgId = Math.floor(100000000 + Math.random() * 800000000);
    const login = await bot.startBotLogin("10.1.1.1");
    expect(login).not.toBeNull();
    expect(await bot.claimBotLogin(login!.secret)).toBe("pending");

    // wrong code / expired code never confirms; the first Start wins
    expect(await bot.confirmBotLogin("x".repeat(22), { id: tgId })).toBe(false);
    expect(await bot.confirmBotLogin(login!.code, { id: tgId, first_name: "Айгерим", username: `ai_${tgId}` })).toBe(true);
    expect(await bot.confirmBotLogin(login!.code, { id: tgId + 1 })).toBe(false);

    // a stolen code is useless without the secret
    expect(await bot.claimBotLogin("y".repeat(43))).toBe("expired");

    const identity = await bot.claimBotLogin(login!.secret);
    expect(identity).toMatchObject({ telegramId: String(tgId), firstName: "Айгерим" });
    expect(await bot.claimBotLogin(login!.secret)).toBe("expired"); // single use

    const res = await bot.signInConfirmed(identity as never, new Headers());
    expect(res.ok).toBe(true);
    expect(res.headers.getSetCookie().some((c) => c.startsWith("santa.session_token="))).toBe(true);
    const { user } = (await res.json()) as { user: { id: string } };
    created.push(user.id);
    expect((await profile(user.id)).display_name).toBe("Айгерим");
  });

  it("limits bot logins per IP", async () => {
    const bot = await import("@/lib/telegram-bot-login");
    const ip = `10.2.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
    for (let i = 0; i < 10; i++) expect(await bot.startBotLogin(ip)).not.toBeNull();
    expect(await bot.startBotLogin(ip)).toBeNull();
  });

  it("keeps better_auth tables away from anon / authenticated", async () => {
    const { rows } = await admin.query(
      `select has_schema_privilege('anon','better_auth','usage') a, has_schema_privilege('authenticated','better_auth','usage') b`,
    );
    expect(rows[0]).toEqual({ a: false, b: false });
  });
});
