import { describe, expect, it } from "vitest";
import { buildRound } from "./round";
import type { ProductView } from "./types";

const p = (key: string, overBudget = false): ProductView => ({
  key,
  marketplace: "wb",
  title: key,
  brand: null,
  price: 1000,
  oldPrice: null,
  currency: "KZT",
  approx: false,
  rating: null,
  reviews: null,
  imageUrl: null,
  url: `https://global.wildberries.ru/catalog/${key.slice(3)}/detail.aspx`,
  overBudget,
});

describe("buildRound", () => {
  it("takes one product from each liked card in turn, pricier ones last", () => {
    const round = buildRound(
      [
        { title: "Плед", products: [p("wb:1"), p("wb:2", true), p("wb:3")] },
        { title: "Свеча", products: [p("wb:10"), p("wb:11")] },
      ],
      { skip: new Set(), perSource: 5 },
    );
    expect(round.map((c) => c.product.key)).toEqual(["wb:1", "wb:10", "wb:3", "wb:11", "wb:2"]);
    expect(round[1].because).toBe("Свеча");
  });

  it("skips seen products, repeats nothing and caps each card", () => {
    const round = buildRound(
      [
        { title: "A", products: [p("wb:1"), p("wb:2"), p("wb:3"), p("wb:4")] },
        { title: "B", products: [p("wb:2"), p("wb:5")] },
      ],
      { skip: new Set(["wb:1"]), perSource: 2 },
    );
    expect(round.map((c) => c.product.key)).toEqual(["wb:2", "wb:3", "wb:5"]);
  });

  it("is empty without products", () => {
    expect(buildRound([{ title: "A", products: [] }], { skip: new Set(), perSource: 3 })).toEqual([]);
  });
});
