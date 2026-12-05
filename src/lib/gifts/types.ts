import type { Locale } from "@/i18n";

export const GIFT_CATEGORIES = [
  "tech",
  "books",
  "home",
  "care",
  "food",
  "hobby",
  "sport",
  "experience",
  "style",
  "fun",
] as const;

export type GiftCategory = (typeof GIFT_CATEGORIES)[number];

export type SwipeVerdict = "like" | "superlike" | "dislike";

/** A card as the deck shows it: already localized and priced in the group currency. */
export type GiftCard = {
  key: string;
  title: string;
  description: string;
  emoji: string;
  category: GiftCategory;
  priceMin: number;
  priceMax: number;
  source: "bank" | "ai";
  /** Price range formatted on the server: browsers lack some locales (kk) and would format differently. */
  priceLabel?: string;
};

type BankText = { title: string; description: string };

/** A curated card. Prices are in KZT; they are converted to the group currency. */
export type BankCard = {
  id: string;
  emoji: string;
  category: GiftCategory;
  kzt: readonly [min: number, max: number];
} & Record<Locale, BankText>;
