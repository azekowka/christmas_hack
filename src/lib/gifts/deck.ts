/**
 * Pure logic of the gift swipe deck: prices in the group currency, which
 * cards fit the budget, the order of the deck, and how swipes turn into
 * weights ("weighted gifts") that the Santa and the AI use.
 */
import type { Locale } from "@/i18n";
import {
  GIFT_CATEGORIES,
  type BankCard,
  type GiftCard,
  type GiftCategory,
  type SwipeVerdict,
} from "./types";

export type Currency = "KZT" | "RUB" | "USD" | "EUR";

/** Rough KZT value of one unit of each currency; good enough for gift price ranges. */
export const KZT_PER_UNIT: Record<Currency, number> = { KZT: 1, RUB: 5.5, USD: 500, EUR: 540 };

export const VERDICT_WEIGHT: Record<SwipeVerdict, number> = { superlike: 3, like: 1, dislike: -1 };

export function isGiftCategory(value: string): value is GiftCategory {
  return (GIFT_CATEGORIES as readonly string[]).includes(value);
}

/** Rounds a price so it reads like a price tag: 12 340 -> 12 500, 87 -> 85. */
export function roundPrice(n: number): number {
  if (n <= 0) return 0;
  const step = n < 20 ? 1 : n < 200 ? 5 : n < 2000 ? 50 : n < 20000 ? 500 : 1000;
  return Math.max(step, Math.round(n / step) * step);
}

export function fromKzt(kzt: number, currency: string): number {
  const rate = KZT_PER_UNIT[currency as Currency] ?? 1;
  return roundPrice(kzt / rate);
}

export function localizeBankCard(card: BankCard, locale: Locale, currency: string): GiftCard {
  const text = card[locale] ?? card.ru;
  return {
    key: `bank:${card.id}`,
    title: text.title,
    description: text.description,
    emoji: card.emoji,
    category: card.category,
    priceMin: fromKzt(card.kzt[0], currency),
    priceMax: fromKzt(card.kzt[1], currency),
    source: "bank",
  };
}

/** A card fits when it can be bought within ~120% of the budget and is not a token trinket. */
export function fitsBudget(priceMin: number, priceMax: number, budget: number): boolean {
  return priceMin <= budget * 1.2 && priceMax >= budget * 0.15;
}

/** 1 when the typical price sits in 45–110% of the budget, falling off on both sides. */
export function budgetFit(priceMin: number, priceMax: number, budget: number): number {
  if (budget <= 0) return 0;
  const ratio = (priceMin + priceMax) / 2 / budget;
  if (ratio >= 0.45 && ratio <= 1.1) return 1;
  if (ratio < 0.45) return Math.max(0, ratio / 0.45);
  return Math.max(0, 1 - (ratio - 1.1) * 2);
}

/** Deterministic pseudo-random number in [0, 1) from a string (FNV-1a). */
export function hashUnit(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) / 0x100000000;
}

/**
 * The starting deck: bank cards that fit the budget, best budget match
 * first with a per-user shuffle, categories interleaved so the first cards
 * show the whole range.
 */
export function buildBankDeck(
  bank: readonly BankCard[],
  opts: { locale: Locale; currency: string; budget: number; seed: string; exclude?: ReadonlySet<string> },
): GiftCard[] {
  const scored = bank
    .map((card) => localizeBankCard(card, opts.locale, opts.currency))
    .filter((card) => !opts.exclude?.has(card.key))
    .filter((card) => fitsBudget(card.priceMin, card.priceMax, opts.budget))
    .map((card) => ({
      card,
      score:
        budgetFit(card.priceMin, card.priceMax, opts.budget) + hashUnit(`${opts.seed}:${card.key}`) * 0.6,
    }))
    .sort((a, b) => b.score - a.score);

  const byCategory = new Map<GiftCategory, GiftCard[]>();
  for (const { card } of scored) {
    const list = byCategory.get(card.category) ?? [];
    list.push(card);
    byCategory.set(card.category, list);
  }
  const lanes = [...byCategory.values()];
  const deck: GiftCard[] = [];
  for (let round = 0; deck.length < scored.length; round++) {
    for (const lane of lanes) if (lane[round]) deck.push(lane[round]);
  }
  return deck;
}

export type SwipeLike = { category: string; verdict: SwipeVerdict };

/** Sum of verdict weights per category: superlike +3, like +1, dislike −1. */
export function categoryWeights(swipes: readonly SwipeLike[]): Partial<Record<GiftCategory, number>> {
  const weights: Partial<Record<GiftCategory, number>> = {};
  for (const s of swipes) {
    const category = isGiftCategory(s.category) ? s.category : "fun";
    weights[category] = (weights[category] ?? 0) + VERDICT_WEIGHT[s.verdict];
  }
  return weights;
}

/** Categories sorted by weight, strongest first, only those with a positive weight. */
export function topCategories(weights: Partial<Record<GiftCategory, number>>, limit = 3): GiftCategory[] {
  return (Object.entries(weights) as [GiftCategory, number][])
    .filter(([, w]) => w > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([c]) => c);
}

/**
 * Index of the card to show next. Cards from liked categories come sooner,
 * disliked ones later, the last two categories shown are not repeated, and
 * the original order breaks ties, so the deck adapts without collapsing
 * into one category.
 */
export function pickNextIndex(
  queue: readonly GiftCard[],
  weights: Partial<Record<GiftCategory, number>>,
  recentCategories: readonly string[],
): number {
  if (queue.length === 0) return -1;
  const recent = recentCategories.slice(-2);
  let best = 0;
  let bestScore = -Infinity;
  const horizon = Math.min(queue.length, 12);
  for (let i = 0; i < horizon; i++) {
    const card = queue[i];
    const w = weights[card.category] ?? 0;
    const affinity = Math.max(-2, Math.min(4, w)) * 0.5;
    const streak = recent.filter((c) => c === card.category).length;
    const repeat = streak === 2 ? 3 : streak === 1 ? 0.8 : 0;
    const aiBonus = card.source === "ai" ? 0.4 : 0;
    const score = affinity + aiBonus - repeat - i * 0.15;
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

/** Moves the best next card to the front; the rest keeps its order. */
export function reorderQueue(
  queue: readonly GiftCard[],
  weights: Partial<Record<GiftCategory, number>>,
  recentCategories: readonly string[],
): GiftCard[] {
  const i = pickNextIndex(queue, weights, recentCategories);
  if (i <= 0) return [...queue];
  return [queue[i], ...queue.slice(0, i), ...queue.slice(i + 1)];
}

/**
 * Mixes freshly generated AI cards into the deck right after the current
 * card, one every other position, so they show up soon instead of after
 * the whole bank. Cards already in the deck are skipped.
 */
export function mergeAiCards(queue: readonly GiftCard[], cards: readonly GiftCard[]): GiftCard[] {
  const keys = new Set(queue.map((c) => c.key));
  const fresh = cards.filter((c) => !keys.has(c.key));
  if (queue.length === 0) return [...fresh];
  const out: GiftCard[] = [queue[0]];
  let i = 1;
  for (const card of fresh) {
    out.push(card);
    if (i < queue.length) out.push(queue[i++]);
  }
  return [...out, ...queue.slice(i)];
}

export type RankedSwipe = {
  card_key: string;
  title: string;
  verdict: SwipeVerdict;
  created_at: string;
};

/** Liked cards, superlikes first, then the most recent. */
export function rankLikes<T extends RankedSwipe>(swipes: readonly T[]): T[] {
  return swipes
    .filter((s) => s.verdict !== "dislike")
    .sort(
      (a, b) =>
        VERDICT_WEIGHT[b.verdict] - VERDICT_WEIGHT[a.verdict] || b.created_at.localeCompare(a.created_at),
    );
}

/** Where the Santa can search for an idea: Wildberries for RUB groups, Kaspi otherwise (the shops we import from). */
export function marketplaceSearchUrl(query: string, currency: string): string {
  const q = encodeURIComponent(query.trim());
  return currency === "RUB" ? `https://www.wildberries.ru/catalog/0/search.aspx?search=${q}` : `https://kaspi.kz/shop/search/?text=${q}`;
}

/** Stable key for an AI card, so the same idea is never swiped twice. */
export function aiCardKey(title: string): string {
  const slug = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `ai:${slug || Math.floor(hashUnit(title) * 1e9).toString(36)}`;
}
