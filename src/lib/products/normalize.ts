/**
 * Apify rows → MarketProduct. Field names follow the default actors
 * (checked on their Apify Store pages):
 *   WB   zinin~wildberries-scraper:        id, name, brand, url, imageUrl,
 *                                          price { value, currency, originalValue }, rating { value, count }
 *   Ozon dami_studio~ozon-products-scraper: sku | productId, title, brand, price, oldPrice, currency,
 *                                          rating, reviewCount, imageUrl | images[], url
 * Error rows ({ error, … }) and anything malformed are dropped. Every URL is rebuilt
 * or checked against the marketplace hosts: rows are third-party data.
 */
import type { MarketProduct, ProductMarketplace } from "./types";

/** Same list as private.is_marketplace_image() in the database. */
const IMAGE_HOST =
  /^https:\/\/(basket-[0-9]{2}\.wbbasket\.ru|[a-z0-9-]+\.geobasket\.net|ir(-[0-9]+)?\.ozone\.ru|cdn[0-9]*\.ozone\.ru|resources\.cdn-kaspi\.kz)\/[^\s"'<>]+$/;

export function isMarketplaceImage(url: unknown): url is string {
  return typeof url === "string" && url.length <= 500 && IMAGE_HOST.test(url);
}

/** Where a WB card opens: the Kazakhstan storefront (the article number is the same everywhere). */
export const WB_SITE = "https://global.wildberries.ru";

export function wbProductUrl(id: string): string {
  return `${WB_SITE}/catalog/${id}/detail.aspx`;
}

/**
 * WB photo from the Almaty CDN. Any of its hosts serves any article, so the
 * photo does not depend on what the scraper returned.
 */
export function wbImageUrl(id: string): string {
  const n = Number(id);
  const host = `alm-basket-cdn-0${(n % 5) + 1}.geobasket.net`;
  return `https://${host}/vol${Math.floor(n / 1e5)}/part${Math.floor(n / 1e3)}/${id}/images/c516x688/1.webp`;
}

export function toNumber(value: unknown): number | null {
  if (value && typeof value === "object" && "value" in value) value = (value as { value: unknown }).value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[\s  ]/g, "").replace(/[^\d.,-]/g, "").replace(",", ".");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

const price = (value: unknown) => {
  const n = toNumber(value);
  return n !== null && n >= 1 && n <= 100_000_000 ? Math.round(n) : null;
};

const rating = (value: unknown) => {
  const n = toNumber(value);
  return n !== null && n >= 0 && n <= 5 ? Math.round(n * 10) / 10 : null;
};

const count = (value: unknown) => {
  const n = toNumber(value);
  return n !== null && n >= 0 ? Math.round(n) : null;
};

const text = (value: unknown, max: number) => {
  if (typeof value !== "string") return null;
  const t = value.replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : null;
};

const currency = (value: unknown): "KZT" | "RUB" => (value === "KZT" ? "KZT" : "RUB");

const ARTICLE = /^\d{4,20}$/;

function mapWb(row: Record<string, unknown>): MarketProduct | null {
  const id = String(row.id ?? row.nmId ?? "").trim();
  const title = text(row.name ?? row.title, 300);
  if (!ARTICLE.test(id) || !title) return null;
  const p = row.price && typeof row.price === "object" ? (row.price as Record<string, unknown>) : { value: row.price };
  const r = row.rating && typeof row.rating === "object" ? (row.rating as Record<string, unknown>) : { value: row.rating };
  const now = price(p.value);
  const before = price(p.originalValue);
  return {
    key: `wb:${id}`,
    marketplace: "wb",
    externalId: id,
    title,
    brand: text(row.brand, 120),
    price: now,
    oldPrice: before && now && before > now ? before : null,
    currency: currency(p.currency),
    rating: rating(r.value),
    reviews: count(r.count ?? row.feedbacks ?? row.reviewCount),
    imageUrl: wbImageUrl(id),
    url: wbProductUrl(id),
  };
}

const OZON_URL = /^https:\/\/(www\.)?ozon\.(ru|kz)\/product\/[^\s"'<>]+$/;

function mapOzon(row: Record<string, unknown>): MarketProduct | null {
  const id = String(row.sku ?? row.productId ?? "").trim();
  const title = text(row.title ?? row.name, 300);
  if (!ARTICLE.test(id) || !title) return null;
  let url = typeof row.url === "string" ? row.url.trim() : "";
  if (url.startsWith("/")) url = `https://www.ozon.ru${url}`;
  if (!OZON_URL.test(url) || url.length > 600) url = `https://www.ozon.ru/product/${id}/`;
  const images = Array.isArray(row.images) ? row.images : [];
  const image = [row.imageUrl, ...images].find(isMarketplaceImage) ?? null;
  const now = price(row.price);
  const before = price(row.oldPrice);
  return {
    key: `ozon:${id}`,
    marketplace: "ozon",
    externalId: id,
    title,
    brand: text(row.brand, 120),
    price: now,
    oldPrice: before && now && before > now ? before : null,
    currency: currency(row.currency),
    rating: rating(row.rating),
    reviews: count(row.reviewCount ?? row.reviews),
    imageUrl: image,
    url,
  };
}

/** Normalizes one actor's dataset; duplicates (same article) keep the first row. */
export function normalizeRows(marketplace: ProductMarketplace, rows: unknown[]): MarketProduct[] {
  const map = marketplace === "wb" ? mapWb : mapOzon;
  const seen = new Set<string>();
  const out: MarketProduct[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object" || (row as { error?: unknown }).error) continue;
    const product = map(row as Record<string, unknown>);
    if (!product || seen.has(product.key)) continue;
    seen.add(product.key);
    out.push(product);
  }
  return out;
}
