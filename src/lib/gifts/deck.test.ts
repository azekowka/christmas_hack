import { describe, expect, it } from "vitest";
import {
  aiCardKey,
  budgetFit,
  buildBankDeck,
  categoryWeights,
  fitsBudget,
  fromKzt,
  mergeAiCards,
  rankLikes,
  reorderQueue,
  roundPrice,
  topCategories,
} from "./deck";
import type { BankCard, GiftCard } from "./types";

const text = (t: string) => ({ title: t, description: `${t} desc` });
function bankCard(id: string, category: BankCard["category"], min: number, max: number): BankCard {
  return { id, emoji: "🎁", category, kzt: [min, max], ru: text(`ru ${id}`), kk: text(`kk ${id}`), en: text(`en ${id}`) };
}

function card(key: string, category: GiftCard["category"], source: GiftCard["source"] = "bank"): GiftCard {
  return { key, title: key, description: "", emoji: "🎁", category, priceMin: 1000, priceMax: 2000, source };
}

describe("prices", () => {
  it("rounds to price-tag steps", () => {
    expect(roundPrice(12340)).toBe(12500);
    expect(roundPrice(23600)).toBe(24000);
    expect(roundPrice(1234)).toBe(1250);
    expect(roundPrice(87)).toBe(85);
    expect(roundPrice(3)).toBe(3);
    expect(roundPrice(0)).toBe(0);
  });

  it("converts KZT to the group currency", () => {
    expect(fromKzt(20000, "KZT")).toBe(20000);
    expect(fromKzt(20000, "USD")).toBe(40);
    expect(fromKzt(20000, "RUB")).toBe(3500);
    expect(fromKzt(20000, "XXX")).toBe(20000);
  });

  it("keeps cards that fit the budget and drops luxury and trinkets", () => {
    expect(fitsBudget(12000, 25000, 20000)).toBe(true);
    expect(fitsBudget(40000, 90000, 20000)).toBe(false);
    expect(fitsBudget(500, 2000, 20000)).toBe(false);
    expect(budgetFit(12000, 20000, 20000)).toBe(1);
    expect(budgetFit(2000, 3000, 20000)).toBeLessThan(0.5);
  });
});

describe("buildBankDeck", () => {
  const bank = [
    bankCard("earbuds", "tech", 12000, 25000),
    bankCard("watch", "tech", 40000, 90000),
    bankCard("book", "books", 3000, 7000),
    bankCard("candle", "home", 4000, 9000),
    bankCard("blender", "home", 15000, 30000),
    bankCard("spa", "experience", 15000, 25000),
  ];

  it("filters by budget, localizes and interleaves categories", () => {
    const deck = buildBankDeck(bank, { locale: "en", currency: "KZT", budget: 20000, seed: "u1" });
    const keys = deck.map((c) => c.key);
    expect(keys).not.toContain("bank:watch");
    expect(keys).toContain("bank:earbuds");
    expect(deck[0].title.startsWith("en ")).toBe(true);
    const firstCategories = deck.slice(0, 4).map((c) => c.category);
    expect(new Set(firstCategories).size).toBe(4);
  });

  it("shows expensive cards for a big budget and skips swiped cards", () => {
    const deck = buildBankDeck(bank, {
      locale: "ru",
      currency: "KZT",
      budget: 60000,
      seed: "u1",
      exclude: new Set(["bank:earbuds"]),
    });
    const keys = deck.map((c) => c.key);
    expect(keys).toContain("bank:watch");
    expect(keys).not.toContain("bank:earbuds");
  });

  it("is deterministic per seed", () => {
    const a = buildBankDeck(bank, { locale: "ru", currency: "KZT", budget: 20000, seed: "same" });
    const b = buildBankDeck(bank, { locale: "ru", currency: "KZT", budget: 20000, seed: "same" });
    expect(a.map((c) => c.key)).toEqual(b.map((c) => c.key));
  });
});

describe("weights", () => {
  it("sums verdicts per category", () => {
    const w = categoryWeights([
      { category: "tech", verdict: "superlike" },
      { category: "tech", verdict: "like" },
      { category: "books", verdict: "dislike" },
      { category: "unknown", verdict: "like" },
    ]);
    expect(w).toEqual({ tech: 4, books: -1, fun: 1 });
    expect(topCategories(w)).toEqual(["tech", "fun"]);
  });

  it("brings a liked category forward but avoids repeating the last ones", () => {
    const queue = [card("a", "books"), card("b", "home"), card("c", "tech")];
    expect(reorderQueue(queue, { tech: 4 }, [])[0].key).toBe("c");
    expect(reorderQueue(queue, { tech: 4 }, ["tech", "tech"])[0].key).toBe("a");
    expect(reorderQueue(queue, {}, [])[0].key).toBe("a");
  });

  it("ranks superlikes first, then newest", () => {
    const ranked = rankLikes([
      { card_key: "1", title: "1", verdict: "like" as const, created_at: "2026-12-01T00:00:00Z" },
      { card_key: "2", title: "2", verdict: "dislike" as const, created_at: "2026-12-02T00:00:00Z" },
      { card_key: "3", title: "3", verdict: "superlike" as const, created_at: "2026-11-01T00:00:00Z" },
      { card_key: "4", title: "4", verdict: "like" as const, created_at: "2026-12-03T00:00:00Z" },
    ]);
    expect(ranked.map((r) => r.card_key)).toEqual(["3", "4", "1"]);
  });

  it("mixes AI cards in right after the current card, without duplicates", () => {
    const queue = ["q0", "q1", "q2", "q3"].map((k) => card(k, "home"));
    const ai = [card("a1", "tech", "ai"), card("q2", "tech", "ai"), card("a2", "fun", "ai")];
    expect(mergeAiCards(queue, ai).map((c) => c.key)).toEqual(["q0", "a1", "q1", "a2", "q2", "q3"]);
    expect(mergeAiCards([], ai).map((c) => c.key)).toEqual(["a1", "q2", "a2"]);
    expect(mergeAiCards([card("q0", "home")], ai).map((c) => c.key)).toEqual(["q0", "a1", "q2", "a2"]);
  });

  it("builds stable keys for AI cards", () => {
    expect(aiCardKey("Набор для каллиграфии!")).toBe("ai:набор-для-каллиграфии");
    expect(aiCardKey("  Board game: Catan-like ")).toBe("ai:board-game-catan-like");
  });
});
