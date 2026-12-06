import { describe, expect, it } from "vitest";
import { fetchProductPreview, parseShopLink } from "./marketplace";

const json = (body: unknown) => new Response(JSON.stringify(body));
const notFound = () => new Response("", { status: 404 });

describe("parseShopLink", () => {
  it("recognizes marketplace product links", () => {
    expect(parseShopLink("https://www.wildberries.ru/catalog/180445466/detail.aspx?size=1")).toEqual({ shop: "wb", id: 180445466 });
    expect(parseShopLink("https://wildberries.kz/catalog/37806216/detail.aspx")).toEqual({ shop: "wb", id: 37806216 });
    expect(parseShopLink("https://kaspi.kz/shop/p/apple-iphone-15-128gb-chernyi-113137790/?c=750000000")).toEqual({
      shop: "kaspi",
      id: "113137790",
      slug: "apple-iphone-15-128gb-chernyi",
    });
  });

  it("recognizes Ozon links and a bare Wildberries article number", () => {
    expect(parseShopLink("https://www.ozon.ru/product/termos-stalnoy-3941676522/?at=abc")).toEqual({
      shop: "ozon",
      id: "3941676522",
      slug: "termos-stalnoy",
    });
    expect(parseShopLink("https://ozon.kz/product/3941676522/")).toEqual({ shop: "ozon", id: "3941676522", slug: "" });
    expect(parseShopLink(" 418367097 ")).toEqual({ shop: "wb", id: 418367097 });
    expect(parseShopLink("Артикул: 418367097")).toEqual({ shop: "wb", id: 418367097 });
    expect(parseShopLink("арт. 418367097")).toEqual({ shop: "wb", id: 418367097 });
  });

  it("refuses everything else", () => {
    for (const url of [
      "https://evil.com/catalog/123456/detail.aspx",
      "https://wildberries.ru.evil.com/catalog/123456/",
      "https://kaspi.kz/shop/c/smartphones/",
      "https://ozon.ru.evil.com/product/x-3941676522/",
      "https://www.ozon.ru/category/termosy/",
      "12345",
      "418367097 и ещё текст",
      "javascript:alert(1)",
      "not a url",
    ]) {
      expect(parseShopLink(url)).toBeNull();
    }
  });
});

describe("fetchProductPreview", () => {
  it("reads a Wildberries card from whichever basket has it", async () => {
    const seen: string[] = [];
    const fetcher = (async (url: string) => {
      seen.push(url);
      if (!url.startsWith("https://basket-03.")) return notFound();
      if (url.endsWith("card.json")) return json({ imt_name: "Кружка", media: { photo_count: 2 } });
      return json([{ price: { RUB: 150000 } }, { price: { RUB: 119767 } }]);
    }) as typeof fetch;
    expect(await fetchProductPreview("https://www.wildberries.ru/catalog/37806216/detail.aspx", fetcher)).toEqual({
      title: "Кружка",
      imageUrl: "https://basket-03.wbbasket.ru/vol378/part37806/37806216/images/big/1.webp",
      price: 1198,
      currency: "RUB",
    });
    expect(seen.every((u) => /^https:\/\/basket-\d{2}\.wbbasket\.ru\//.test(u))).toBe(true);
  });

  it("parses Kaspi page meta and falls back to the slug when blocked", async () => {
    const page = `<meta property="og:title" content="Apple iPhone 15 128Gb черный - Kaspi Магазин">
      <meta property="og:image" content="https://resources.cdn-kaspi.kz/img/m/p/abc.jpg">
      <script>{"price":389990}</script>`;
    const ok = (async () => new Response(page)) as typeof fetch;
    expect(await fetchProductPreview("https://kaspi.kz/shop/p/apple-iphone-15-128gb-chernyi-113137790/", ok)).toEqual({
      title: "Apple iPhone 15 128Gb черный",
      imageUrl: "https://resources.cdn-kaspi.kz/img/m/p/abc.jpg",
      price: 389990,
      currency: "KZT",
    });

    const blocked = (async () => new Response("captcha", { status: 429 })) as typeof fetch;
    expect(await fetchProductPreview("https://kaspi.kz/shop/p/apple-iphone-15-128gb-chernyi-113137790/", blocked)).toEqual({
      title: "Apple iphone 15 128gb chernyi",
      imageUrl: null,
      price: null,
      currency: null,
    });
  });

  it("drops images that are not on the Kaspi CDN", async () => {
    const page = `<meta property="og:title" content="X"><meta property="og:image" content="https://tracker.example/p.gif">`;
    const res = await fetchProductPreview("https://kaspi.kz/shop/p/x-1234567/", (async () => new Response(page)) as typeof fetch);
    expect(res?.imageUrl).toBeNull();
  });
});
