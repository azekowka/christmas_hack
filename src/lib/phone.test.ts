import { describe, expect, it } from "vitest";
import { isAllowedPhone, isPlaceholderEmail, normalizePhone, phonePlaceholderEmail } from "./phone";

describe("normalizePhone", () => {
  it.each([
    ["+7 701 123 45 67", "+77011234567"],
    ["8 (701) 123-45-67", "+77011234567"],
    ["7011234567", "+77011234567"],
    ["+998 90 123 45 67", "+998901234567"],
  ])("%s → %s", (input, expected) => expect(normalizePhone(input)).toBe(expected));

  it.each(["", "abc", "123", "+0 123 456 789 0", "+1234567890123456"])("rejects %j", (input) =>
    expect(normalizePhone(input)).toBeNull(),
  );
});

describe("isAllowedPhone", () => {
  it("accepts allowed countries only", () => {
    expect(isAllowedPhone("+77011234567")).toBe(true);
    expect(isAllowedPhone("+998901234567")).toBe(true);
    expect(isAllowedPhone("+12025550123")).toBe(false);
    expect(isAllowedPhone("77011234567")).toBe(false);
  });
});

describe("placeholder e-mail", () => {
  it("is recognised and never real", () => {
    expect(isPlaceholderEmail(phonePlaceholderEmail("+77011234567"))).toBe(true);
    expect(isPlaceholderEmail("telegram.placeholder.invalid")).toBe(true);
    expect(isPlaceholderEmail("a@b.kz")).toBe(false);
    expect(isPlaceholderEmail(null)).toBe(true);
  });
});
