/** Client-safe links to a marketplace's own search: the fallback when we have no products yet. */
import type { ProductMarketplace } from "./types";

export const MARKETPLACE_NAME: Record<ProductMarketplace, string> = { wb: "Wildberries", ozon: "Ozon" };

export function marketplaceSearchLink(marketplace: ProductMarketplace, query: string): string {
  const q = encodeURIComponent(query.trim());
  return marketplace === "wb"
    ? `https://global.wildberries.ru/catalog/0/search.aspx?search=${q}`
    : `https://ozon.kz/search/?text=${q}`;
}
