/** Real products from marketplaces, found by a search query (see search.ts). */

export const PRODUCT_MARKETPLACES = ["wb", "ozon"] as const;
export type ProductMarketplace = (typeof PRODUCT_MARKETPLACES)[number];

export function isProductMarketplace(value: string): value is ProductMarketplace {
  return (PRODUCT_MARKETPLACES as readonly string[]).includes(value);
}

/** One product as stored in public.marketplace_products. Prices are in `currency`. */
export type MarketProduct = {
  key: string; // "wb:418367097"
  marketplace: ProductMarketplace;
  externalId: string;
  title: string;
  brand: string | null;
  price: number | null;
  oldPrice: number | null;
  currency: "KZT" | "RUB";
  rating: number | null;
  reviews: number | null;
  imageUrl: string | null;
  url: string;
};

/** A product card as the browser gets it: price converted to the group currency. */
export type ProductView = {
  key: string;
  marketplace: ProductMarketplace;
  title: string;
  brand: string | null;
  /** In the group currency, rounded; null when unknown. */
  price: number | null;
  oldPrice: number | null;
  currency: string;
  /** True when the price was converted from another currency (shown with ≈). */
  approx: boolean;
  rating: number | null;
  reviews: number | null;
  imageUrl: string | null;
  url: string;
  overBudget: boolean;
};

/** "catalog": no live search ran, the products are near matches from the stored catalog. */
export type MarketplaceState = "ok" | "catalog" | "running" | "error" | "limited" | "disabled";

export type ProductSearchResult = {
  query: string;
  /** True while at least one marketplace is still searching: ask again in a few seconds. */
  pending: boolean;
  marketplaces: Partial<Record<ProductMarketplace, MarketplaceState>>;
  products: ProductView[];
  error?: string;
};
