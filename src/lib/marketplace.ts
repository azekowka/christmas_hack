import "server-only";

export type ProductPreview = {
  title: string;
  imageUrl: string | null;
  price: number | null;
  currency: "KZT" | "RUB" | null;
};

export type ShopLink =
  | { shop: "wb"; id: number }
  | { shop: "kaspi"; id: string; slug: string }
  | { shop: "ozon"; id: string; slug: string };

// Only these hosts are ever fetched, so a pasted link can't make the server call anything else.
export function parseShopLink(raw: string): ShopLink | null {
  // a bare Wildberries article, as people copy it from the card: "418367097" or "Артикул: 418367097"
  const article = raw.trim().match(/^(?:арт(?:икул)?\.?\s*:?\s*)?(\d{6,12})$/i)?.[1];
  if (article) return { shop: "wb", id: Number(article) };
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.replace(/^www\./, "");
  if (/^(wildberries\.(ru|kz|by|am|kg|uz)|wb\.ru)$/.test(host)) {
    const id = url.pathname.match(/\/catalog\/(\d{4,12})(\/|$)/)?.[1];
    return id ? { shop: "wb", id: Number(id) } : null;
  }
  if (host === "kaspi.kz") {
    const m = url.pathname.match(/\/shop\/p\/([a-z0-9-]*?)-?(\d{5,12})\/?$/);
    return m ? { shop: "kaspi", id: m[2], slug: m[1] } : null;
  }
  if (host === "ozon.ru" || host === "ozon.kz") {
    const m = url.pathname.match(/^\/product\/([a-z0-9-]*?)-?(\d{5,20})\/?$/);
    return m ? { shop: "ozon", id: m[2], slug: m[1] } : null;
  }
  return null;
}

/** Key of the product in public.marketplace_products ("wb:123"), if that shop is searched there. */
export function catalogKey(link: ShopLink): string | null {
  return link.shop === "kaspi" ? null : `${link.shop}:${link.id}`;
}

/** A link to the product page, for a pasted article number that has none. */
export function productPageUrl(link: ShopLink): string {
  if (link.shop === "wb") return `https://global.wildberries.ru/catalog/${link.id}/detail.aspx`;
  if (link.shop === "ozon") return `https://www.ozon.ru/product/${link.slug ? `${link.slug}-` : ""}${link.id}/`;
  return `https://kaspi.kz/shop/p/${link.slug ? `${link.slug}-` : ""}${link.id}/`;
}

const get = (url: string, fetcher: typeof fetch, init?: RequestInit) =>
  fetcher(url, { ...init, signal: AbortSignal.timeout(6000), redirect: "error" });

async function wildberries(id: number, fetcher: typeof fetch): Promise<ProductPreview> {
  // The public card API blocks servers; the product CDN doesn't, but the basket host
  // depends on the id range and changes over time, so ask all of them at once.
  const path = `vol${Math.floor(id / 1e5)}/part${Math.floor(id / 1e3)}/${id}`;
  const { base, card } = await Promise.any(
    Array.from({ length: 40 }, async (_, i) => {
      const base = `https://basket-${String(i + 1).padStart(2, "0")}.wbbasket.ru/${path}`;
      const res = await get(`${base}/info/ru/card.json`, fetcher);
      if (!res.ok) throw new Error(String(res.status));
      return { base, card: (await res.json()) as { imt_name?: string; media?: { photo_count?: number } } };
    }),
  );
  let price: number | null = null;
  try {
    const res = await get(`${base}/info/price-history.json`, fetcher);
    if (res.ok) {
      const history = (await res.json()) as { price?: { RUB?: number } }[];
      const kopecks = history.at(-1)?.price?.RUB;
      if (kopecks) price = Math.round(kopecks / 100);
    }
  } catch {
    /* no history for new items: price stays unknown */
  }
  if (!card.imt_name) throw new Error("wb: no name");
  return {
    title: card.imt_name,
    imageUrl: card.media?.photo_count ? `${base}/images/big/1.webp` : null,
    price,
    currency: price ? "RUB" : null,
  };
}

const meta = (html: string, key: string) =>
  html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*content=["']([^"']+)["']`, "i"))?.[1] ??
  html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${key}["']`, "i"))?.[1];

const decode = (s: string) =>
  s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

async function kaspi(link: { id: string; slug: string }, fetcher: typeof fetch): Promise<ProductPreview> {
  // shortcut: kaspi.kz/shop answers bots with a captcha (429) from many IPs; then we only have the slug, upgrade if Kaspi ever opens an API
  const fromSlug: ProductPreview = {
    title: link.slug ? link.slug.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()) : `Kaspi ${link.id}`,
    imageUrl: null,
    price: null,
    currency: null,
  };
  try {
    const res = await get(`https://kaspi.kz/shop/p/${link.slug ? `${link.slug}-` : ""}${link.id}/`, fetcher, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; SecretSantaBot/1.0)", "Accept-Language": "ru" },
    });
    if (!res.ok) return fromSlug;
    const html = await res.text();
    const title = meta(html, "og:title");
    const image = meta(html, "og:image");
    const price = Number(html.match(/"price"\s*:\s*"?(\d{2,9})/)?.[1]);
    return {
      title: title ? decode(title).replace(/\s*[-|–]\s*Kaspi.*$/i, "").trim() : fromSlug.title,
      imageUrl: image?.startsWith("https://resources.cdn-kaspi.kz/") ? image : null,
      price: price > 0 ? price : null,
      currency: price > 0 ? "KZT" : null,
    };
  } catch {
    return fromSlug;
  }
}

// Ozon answers bots with a challenge page; the slug is all we have without the product search cache.
const ozon = (link: { id: string; slug: string }): ProductPreview => ({
  title: link.slug ? link.slug.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()) : `Ozon ${link.id}`,
  imageUrl: null,
  price: null,
  currency: null,
});

export async function fetchProductPreview(raw: string, fetcher: typeof fetch = fetch): Promise<ProductPreview | null> {
  const link = parseShopLink(raw);
  if (!link) return null;
  const preview =
    link.shop === "wb" ? await wildberries(link.id, fetcher) : link.shop === "ozon" ? ozon(link) : await kaspi(link, fetcher);
  return { ...preview, title: preview.title.slice(0, 200) };
}
