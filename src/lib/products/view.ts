/** Catalog product → card for the browser: price in the group currency, budget flag. */
import { KZT_PER_UNIT, type Currency } from "@/lib/gifts/deck";
import type { MarketProduct, ProductView } from "./types";

const rate = (currency: string) => KZT_PER_UNIT[currency as Currency] ?? 1;

/** Converts with the same rough rates as the gift deck; tenge rounded to 10. */
export function convertPrice(amount: number | null, from: string, to: string): number | null {
  if (amount === null) return null;
  if (from === to) return amount;
  const value = (amount * rate(from)) / rate(to);
  return to === "KZT" ? Math.max(10, Math.round(value / 10) * 10) : Math.max(1, Math.round(value));
}

/** Allowed overshoot, same as the swipe deck's fitsBudget(). */
const BUDGET_SLACK = 1.2;

export function toProductView(p: MarketProduct, opts: { currency: string; budget: number | null }): ProductView {
  const price = convertPrice(p.price, p.currency, opts.currency);
  return {
    key: p.key,
    marketplace: p.marketplace,
    title: p.title,
    brand: p.brand,
    price,
    oldPrice: convertPrice(p.oldPrice, p.currency, opts.currency),
    currency: opts.currency,
    approx: p.currency !== opts.currency,
    rating: p.rating,
    reviews: p.reviews,
    imageUrl: p.imageUrl,
    url: p.url,
    overBudget: Boolean(opts.budget && price !== null && price > opts.budget * BUDGET_SLACK),
  };
}

/** Products within the budget first; the search order is kept inside each half. */
export function budgetFirst(views: ProductView[]): ProductView[] {
  return [...views.filter((v) => !v.overBudget), ...views.filter((v) => v.overBudget)];
}
