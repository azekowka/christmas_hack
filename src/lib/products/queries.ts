import { GIFT_BANK } from "@/lib/gifts/bank";

const BANK_RU = new Map(GIFT_BANK.map((c) => [`bank:${c.id}`, c.ru.title]));

/**
 * What to search the shops for, for a swiped card. Bank cards always search
 * their Russian title, whatever the user's language: WB and Ozon search in
 * Russian, and the cache (prewarm, demo catalog) is filled under those titles.
 * AI cards keep their own title.
 */
export function productQueryFor(cardKey: string, title: string): string {
  return BANK_RU.get(cardKey) ?? title;
}
