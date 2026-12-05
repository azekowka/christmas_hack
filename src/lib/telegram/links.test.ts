import { describe, expect, it } from "vitest";
import { botLink, groupStartParam, joinStartParam, localeFromTelegram, miniAppUrl, startParamToPath } from "./links";

describe("telegram deep links", () => {
  it("round-trips invites and groups, rejects anything else", () => {
    expect(startParamToPath(joinStartParam("k7q2-m9xa"))).toBe("/join/K7Q2M9XA");
    const id = "269dbd98-fcbe-4de4-9f8d-95b5f142f3c9";
    expect(startParamToPath(groupStartParam(id))).toBe(`/groups/${id}`);
    for (const bad of ["", "join_", "join_../x", "g_not-a-uuid", "https://evil.example", "join_ab"]) expect(startParamToPath(bad)).toBeNull();
  });

  it("builds bot and mini app links", () => {
    expect(botLink("santa_bot", "join_ABCD1234")).toBe("https://t.me/santa_bot?start=join_ABCD1234");
    expect(miniAppUrl("https://x.app")).toBe("https://x.app/tg");
    expect(miniAppUrl("https://x.app", "/join/ABCD")).toBe("https://x.app/tg?next=%2Fjoin%2FABCD");
  });

  it("maps telegram languages to ours", () => {
    expect(localeFromTelegram("kk")).toBe("kk");
    expect(localeFromTelegram("uk")).toBe("ru");
    expect(localeFromTelegram(undefined)).toBe("ru");
    expect(localeFromTelegram("de")).toBe("en");
  });
});
