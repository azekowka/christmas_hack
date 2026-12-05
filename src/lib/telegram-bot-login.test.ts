import { createHash, createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/server", () => ({ auth: {}, getPool: () => ({}) }));
const { botMessage, signedWidgetData } = await import("./telegram-bot-login");

describe("signedWidgetData", () => {
  it("signs the way the Telegram Login Widget does (data-check-string, HMAC with sha256(bot token))", () => {
    const signed = signedWidgetData({ telegramId: "42", firstName: "Аян", username: "ayan" }, "1:TOKEN", 1_700_000_000_000);
    const check = ["auth_date=1700000000", "first_name=Аян", "id=42", "username=ayan"].join("\n");
    const expected = createHmac("sha256", createHash("sha256").update("1:TOKEN").digest()).update(check).digest("hex");
    expect(signed.hash).toBe(expected);
    expect(signed.id).toBe(42);
  });

  it("falls back to the username, then a constant, when the first name is missing", () => {
    expect(signedWidgetData({ telegramId: "1", firstName: null, username: "u" }, "t").first_name).toBe("u");
    expect(signedWidgetData({ telegramId: "1", firstName: null, username: null }, "t").first_name).toBe("Telegram");
  });
});

describe("botMessage", () => {
  it("answers in the user's language, Russian by default", () => {
    expect(botMessage("kk", "ok")).toMatch(/Дайын/);
    expect(botMessage("en-GB", "ok")).toMatch(/Done/);
    expect(botMessage(undefined, "ok")).toMatch(/Готово/);
  });
});
