import { describe, expect, it } from "vitest";
import { GIFT_BANK } from "@/lib/gifts/bank";
import { productQueryFor } from "./queries";

describe("productQueryFor", () => {
  it("searches a bank card by its Russian title in any language", () => {
    const card = GIFT_BANK[0];
    expect(productQueryFor(`bank:${card.id}`, card.en.title)).toBe(card.ru.title);
    expect(productQueryFor(`bank:${card.id}`, card.kk.title)).toBe(card.ru.title);
  });

  it("keeps the title of AI and unknown cards", () => {
    expect(productQueryFor("ai:termokruzhka", "Термокружка с гравировкой")).toBe("Термокружка с гравировкой");
    expect(productQueryFor("bank:no-such-card", "Something")).toBe("Something");
  });
});
