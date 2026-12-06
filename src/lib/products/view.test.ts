import { describe, expect, it } from "vitest";
import type { MarketProduct } from "./types";
import { budgetFirst, convertPrice, toProductView } from "./view";

const product = (over: Partial<MarketProduct> = {}): MarketProduct => ({
  key: "wb:1000000",
  marketplace: "wb",
  externalId: "1000000",
  title: "Кружка",
  brand: null,
  price: 1000,
  oldPrice: 2000,
  currency: "RUB",
  rating: 4.5,
  reviews: 10,
  imageUrl: null,
  url: "https://global.wildberries.ru/catalog/1000000/detail.aspx",
  ...over,
});

describe("product prices in the group currency", () => {
  it("converts roubles to tenge with the deck rates and marks it approximate", () => {
    const v = toProductView(product(), { currency: "KZT", budget: 10000 });
    expect(v).toMatchObject({ price: 5500, oldPrice: 11000, currency: "KZT", approx: true, overBudget: false });
  });

  it("keeps the price as is in a rouble group", () => {
    expect(toProductView(product(), { currency: "RUB", budget: 5000 })).toMatchObject({ price: 1000, approx: false });
  });

  it("flags products above 120% of the budget and puts them last", () => {
    const cheap = toProductView(product({ key: "wb:1", price: 1000 }), { currency: "KZT", budget: 5000 });
    const pricey = toProductView(product({ key: "wb:2", price: 2000 }), { currency: "KZT", budget: 5000 });
    expect([cheap.overBudget, pricey.overBudget]).toEqual([false, true]);
    expect(budgetFirst([pricey, cheap]).map((v) => v.key)).toEqual(["wb:1", "wb:2"]);
  });

  it("handles unknown prices and currencies", () => {
    expect(convertPrice(null, "RUB", "KZT")).toBeNull();
    expect(convertPrice(100, "RUB", "USD")).toBe(1);
    expect(toProductView(product({ price: null }), { currency: "KZT", budget: 1 }).overBudget).toBe(false);
  });
});
