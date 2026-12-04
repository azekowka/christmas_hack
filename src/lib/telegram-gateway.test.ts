import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

async function load(env: Record<string, string>) {
  vi.resetModules();
  vi.unstubAllEnvs();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  return (await import("./telegram-gateway")).sendTelegramCode;
}
const json = (body: unknown) => new Response(JSON.stringify(body));

afterEach(() => vi.unstubAllGlobals());

describe("sendTelegramCode", () => {
  it("console mode never calls the network", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "info").mockImplementation(() => {});
    const send = await load({ TELEGRAM_GATEWAY_MODE: "console" });
    await send("+77011234567", "123456");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("live mode checks ability, then sends the code with the request id", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ ok: true, result: { request_id: "rq1" } }))
      .mockResolvedValueOnce(json({ ok: true, result: {} }));
    vi.stubGlobal("fetch", fetchMock);
    const send = await load({ TELEGRAM_GATEWAY_MODE: "live", TELEGRAM_GATEWAY_TOKEN: "tok" });
    await send("+77011234567", "123456");
    expect(fetchMock.mock.calls[0][0]).toContain("/checkSendAbility");
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toContain("/sendVerificationMessage");
    expect(init.headers.Authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body)).toMatchObject({ request_id: "rq1", code: "123456", ttl: 300 });
  });

  it("reports numbers without Telegram", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ ok: false, error: "PHONE_NUMBER_INVALID" })));
    const send = await load({ TELEGRAM_GATEWAY_MODE: "live", TELEGRAM_GATEWAY_TOKEN: "tok" });
    await expect(send("+77011234567", "123456")).rejects.toMatchObject({ body: { code: "PHONE_NOT_ON_TELEGRAM" } });
  });

  it("fails loudly when the gateway rejects the message", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(json({ ok: true, result: { request_id: "rq1" } }))
        .mockResolvedValueOnce(json({ ok: false, error: "BALANCE_NOT_ENOUGH" })),
    );
    const send = await load({ TELEGRAM_GATEWAY_MODE: "live", TELEGRAM_GATEWAY_TOKEN: "tok" });
    await expect(send("+77011234567", "123456")).rejects.toMatchObject({ body: { code: "CODE_DELIVERY_FAILED" } });
  });
});
