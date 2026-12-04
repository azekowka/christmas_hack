import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyInitData } from "./init-data";
import {
  joinStartParam,
  linkTokenFromStartParam,
  localeFromTelegram,
  miniAppUrl,
  nameFromTelegram,
  startParamToPath,
} from "./links";

const TOKEN = "123456:TEST-bot-token";
const NOW = Date.UTC(2026, 11, 20, 12, 0, 0);
const authDate = Math.floor(NOW / 1000) - 60;
const user = { id: 987654321, first_name: "Аружан", last_name: "С.", username: "aru", language_code: "kk", allows_write_to_pm: true };

/** Signs fields the way Telegram does, independently of the code under test. */
function sign(fields: Record<string, string>, token = TOKEN) {
  const check = Object.keys(fields)
    .sort()
    .map((k) => `${k}=${fields[k]}`)
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const hash = createHmac("sha256", secret).update(check).digest("hex");
  return new URLSearchParams({ ...fields, hash }).toString();
}

const base = () => ({
  query_id: "AAHdF6IQAAAAAN0XohDhrOrc",
  user: JSON.stringify(user),
  auth_date: String(authDate),
  signature: "c2lnbmF0dXJlLWZyb20tdGVsZWdyYW0",
});

describe("verifyInitData", () => {
  it("accepts data signed with the bot token", () => {
    const data = verifyInitData(sign(base()), TOKEN, { now: NOW });
    expect(data?.user).toMatchObject({ id: 987654321, first_name: "Аружан", username: "aru", allows_write_to_pm: true });
    expect(data?.authDate.getTime()).toBe(authDate * 1000);
    expect(data?.startParam).toBeNull();
  });

  it("returns the signed start_param", () => {
    const data = verifyInitData(sign({ ...base(), start_param: "join_ABCD2345" }), TOKEN, { now: NOW });
    expect(data?.startParam).toBe("join_ABCD2345");
  });

  it("refuses another bot's token", () => {
    expect(verifyInitData(sign(base(), "999:other"), TOKEN, { now: NOW })).toBeNull();
  });

  it("refuses a tampered user", () => {
    const raw = sign(base()).replace(encodeURIComponent('"id":987654321'), encodeURIComponent('"id":1'));
    expect(raw).not.toBe(sign(base()));
    expect(verifyInitData(raw, TOKEN, { now: NOW })).toBeNull();
  });

  it("refuses a field added after signing", () => {
    expect(verifyInitData(`${sign(base())}&start_param=g_x`, TOKEN, { now: NOW })).toBeNull();
  });

  it("refuses a repeated field", () => {
    const raw = sign(base());
    expect(verifyInitData(`${raw}&auth_date=${authDate}`, TOKEN, { now: NOW })).toBeNull();
  });

  it("refuses missing or malformed hashes", () => {
    const raw = new URLSearchParams(base()).toString();
    expect(verifyInitData(raw, TOKEN, { now: NOW })).toBeNull();
    expect(verifyInitData(`${raw}&hash=abc`, TOKEN, { now: NOW })).toBeNull();
    expect(verifyInitData("", TOKEN, { now: NOW })).toBeNull();
    expect(verifyInitData(sign(base()), "", { now: NOW })).toBeNull();
  });

  it("refuses stale and future launch data", () => {
    const old = sign({ ...base(), auth_date: String(authDate - 2 * 86_400) });
    expect(verifyInitData(old, TOKEN, { now: NOW })).toBeNull();
    expect(verifyInitData(sign(base()), TOKEN, { now: NOW, maxAgeSeconds: 30 })).toBeNull();
    const future = sign({ ...base(), auth_date: String(authDate + 3600) });
    expect(verifyInitData(future, TOKEN, { now: NOW })).toBeNull();
  });

  it("refuses data without a valid user, and bots", () => {
    const noUser: Record<string, string> = base();
    delete noUser.user;
    expect(verifyInitData(sign(noUser), TOKEN, { now: NOW })).toBeNull();
    expect(verifyInitData(sign({ ...base(), user: "{not json" }), TOKEN, { now: NOW })).toBeNull();
    expect(verifyInitData(sign({ ...base(), user: JSON.stringify({ first_name: "x" }) }), TOKEN, { now: NOW })).toBeNull();
    const bot = sign({ ...base(), user: JSON.stringify({ ...user, is_bot: true }) });
    expect(verifyInitData(bot, TOKEN, { now: NOW })).toBeNull();
  });
});

describe("telegram links", () => {
  it("maps start parameters to app routes and nothing else", () => {
    expect(startParamToPath("join_abcd2345")).toBe("/join/ABCD2345");
    expect(startParamToPath(joinStartParam("ABCD-2345"))).toBe("/join/ABCD2345");
    expect(startParamToPath("g_0b6f9a3e-1c1d-4a5e-9a51-0e6c3c2b1a00")).toBe("/groups/0b6f9a3e-1c1d-4a5e-9a51-0e6c3c2b1a00");
    for (const bad of ["", null, "join_", "join_../x", "g_123", "https://evil.example", "/groups", "link_x"]) {
      expect(startParamToPath(bad)).toBeNull();
    }
  });

  it("extracts only well-formed link tokens", () => {
    const token = "A".repeat(32);
    expect(linkTokenFromStartParam(`link_${token}`)).toBe(token);
    expect(linkTokenFromStartParam("link_short")).toBeNull();
    expect(linkTokenFromStartParam(`join_${token}`)).toBeNull();
  });

  it("builds the Mini App URL", () => {
    expect(miniAppUrl("https://santa.example")).toBe("https://santa.example/tg");
    expect(miniAppUrl("https://santa.example", "/join/ABCD2345")).toBe("https://santa.example/tg?next=%2Fjoin%2FABCD2345");
  });

  it("picks a language and a name for new accounts", () => {
    expect(localeFromTelegram("kk")).toBe("kk");
    expect(localeFromTelegram("ru")).toBe("ru");
    expect(localeFromTelegram("uk")).toBe("ru");
    expect(localeFromTelegram(undefined)).toBe("ru");
    expect(localeFromTelegram("en-GB")).toBe("en");
    expect(localeFromTelegram("de")).toBe("en");
    expect(nameFromTelegram({ first_name: "  Аружан ", last_name: "С." })).toBe("Аружан С.");
    expect(nameFromTelegram({ first_name: "", username: "aru" })).toBe("aru");
    expect(nameFromTelegram({ first_name: "x".repeat(100) })).toHaveLength(60);
  });
});
