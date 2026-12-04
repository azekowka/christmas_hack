import { describe, expect, it } from "vitest";
import { GIFT_BANK } from "./bank";
import { GIFT_CATEGORIES } from "./types";

const LOCALES = ["ru", "kk", "en"] as const;

describe("GIFT_BANK", () => {
  it("has unique kebab-case ids", () => {
    const ids = GIFT_BANK.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("has 80 cards with an emoji each", () => {
    expect(GIFT_BANK).toHaveLength(80);
    for (const c of GIFT_BANK) expect(c.emoji.length).toBeGreaterThan(0);
  });

  it.each(GIFT_CATEGORIES)("category %s has 8 cards and every price tier", (category) => {
    const cards = GIFT_BANK.filter((c) => c.category === category);
    expect(cards).toHaveLength(8);
    const mins = cards.map((c) => c.kzt[0]);
    expect(mins.filter((m) => m < 8000).length).toBeGreaterThanOrEqual(2);
    expect(mins.filter((m) => m >= 8000 && m < 25000).length).toBeGreaterThanOrEqual(3);
    expect(mins.filter((m) => m >= 25000 && m < 60000).length).toBeGreaterThanOrEqual(2);
    expect(mins.filter((m) => m >= 60000).length).toBeGreaterThanOrEqual(1);
  });

  it("has sane price ranges", () => {
    for (const c of GIFT_BANK) {
      const [min, max] = c.kzt;
      expect(min, c.id).toBeLessThan(max);
      expect(max, c.id).toBeLessThanOrEqual(min * 3);
    }
  });

  it("has non-empty texts within length limits for every locale", () => {
    for (const c of GIFT_BANK) {
      for (const l of LOCALES) {
        const { title, description } = c[l];
        expect(title.length, `${c.id} ${l} title`).toBeGreaterThan(0);
        expect(title.length, `${c.id} ${l} title`).toBeLessThanOrEqual(40);
        expect(title.endsWith("."), `${c.id} ${l} title period`).toBe(false);
        expect(description.length, `${c.id} ${l} description`).toBeGreaterThan(0);
        expect(description.length, `${c.id} ${l} description`).toBeLessThanOrEqual(90);
      }
    }
  });
});
