import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const confirmBotLogin = vi.fn();
const sendBotMessage = vi.fn();
vi.mock("@/lib/telegram-bot-login", () => ({
  confirmBotLogin,
  sendBotMessage,
  botMessage: (_l: string | undefined, key: string) => key,
  webhookSecretMatches: (v: string | null) => v === "s3cret",
}));
const { POST } = await import("./route");

const CODE = "abcdefghijklmnop1234";
const call = (text: string, opts: { secret?: string; type?: string; bot?: boolean } = {}) =>
  POST(
    new NextRequest("http://localhost/api/telegram/webhook", {
      method: "POST",
      headers: { "x-telegram-bot-api-secret-token": opts.secret ?? "s3cret" },
      body: JSON.stringify({
        message: { text, chat: { id: 7, type: opts.type ?? "private" }, from: { id: 7, first_name: "A", is_bot: opts.bot ?? false } },
      }),
    }),
  );

describe("telegram webhook", () => {
  beforeEach(() => {
    confirmBotLogin.mockReset().mockResolvedValue(true);
    sendBotMessage.mockReset();
  });

  it("rejects calls without the secret token", async () => {
    expect((await call(`/start ${CODE}`, { secret: "nope" })).status).toBe(401);
    expect(confirmBotLogin).not.toHaveBeenCalled();
  });

  it("confirms the code from /start and tells the user", async () => {
    expect((await call(`/start ${CODE}`)).status).toBe(200);
    expect(confirmBotLogin).toHaveBeenCalledWith(CODE, expect.objectContaining({ id: 7 }));
    expect(sendBotMessage).toHaveBeenCalledWith(7, "ok");
  });

  it("says the link expired when the code was not accepted", async () => {
    confirmBotLogin.mockResolvedValue(false);
    await call(`/start@my_bot ${CODE}`);
    expect(sendBotMessage).toHaveBeenCalledWith(7, "expired");
  });

  it("ignores groups, bots and malformed codes; plain /start only greets", async () => {
    await call(`/start ${CODE}`, { type: "group" });
    await call(`/start ${CODE}`, { bot: true });
    await call("/start short");
    expect(confirmBotLogin).not.toHaveBeenCalled();
    await call("/start");
    expect(confirmBotLogin).not.toHaveBeenCalled();
    expect(sendBotMessage).toHaveBeenCalledWith(7, "hello");
  });
});
