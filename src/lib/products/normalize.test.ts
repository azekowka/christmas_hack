import { describe, expect, it } from "vitest";
import { isMarketplaceImage, normalizeRows, toNumber, wbImageUrl, wbProductUrl } from "./normalize";

describe("normalizeRows — Wildberries", () => {
  it("maps a zinin~wildberries-scraper row and rebuilds the links from the article", () => {
    const [p] = normalizeRows("wb", [
      {
        id: 418367097,
        name: "  Наушники   беспроводные ",
        brand: "GusBeat",
        url: "https://evil.example/phish",
        imageUrl: "https://tracker.example/p.gif",
        price: { value: 1290, currency: "RUB", originalValue: 3390 },
        rating: { value: 4.3, count: 96716 },
      },
    ]);
    expect(p).toEqual({
      key: "wb:418367097",
      marketplace: "wb",
      externalId: "418367097",
      title: "Наушники беспроводные",
      brand: "GusBeat",
      price: 1290,
      oldPrice: 3390,
      currency: "RUB",
      rating: 4.3,
      reviews: 96716,
      imageUrl: wbImageUrl("418367097"),
      url: "https://global.wildberries.ru/catalog/418367097/detail.aspx",
    });
    expect(isMarketplaceImage(p.imageUrl)).toBe(true);
  });

  it("drops error rows, rows without an article or name, and duplicates", () => {
    const rows = normalizeRows("wb", [
      { error: "No results", query: "x" },
      { id: "abc", name: "x" },
      { id: 123456, name: "" },
      null,
      "junk",
      { id: 123456, name: "Кружка", price: 500 },
      { id: 123456, name: "Кружка ещё раз" },
    ]);
    expect(rows.map((r) => [r.key, r.title, r.price])).toEqual([["wb:123456", "Кружка", 500]]);
  });

  it("ignores an old price that is not higher than the current one", () => {
    const [p] = normalizeRows("wb", [{ id: 123456, name: "x", price: { value: 900, originalValue: 900 } }]);
    expect(p.oldPrice).toBeNull();
  });
});

describe("normalizeRows — Ozon", () => {
  const row = {
    sku: "3941676522",
    productId: "3941676522",
    title: "Термос стальной 0,5 л",
    brand: null,
    price: "1 990 ₽",
    oldPrice: 2990,
    currency: "RUB",
    rating: 4.8,
    reviewCount: 1200,
    images: ["https://tracker.example/p.gif", "https://ir.ozone.ru/s3/multimedia-1-x/wc1000/7000000000.jpg"],
    url: "https://www.ozon.ru/product/termos-stalnoy-3941676522/",
  };

  it("maps a dami_studio~ozon-products-scraper row and takes the first CDN image", () => {
    expect(normalizeRows("ozon", [row])[0]).toEqual({
      key: "ozon:3941676522",
      marketplace: "ozon",
      externalId: "3941676522",
      title: "Термос стальной 0,5 л",
      brand: null,
      price: 1990,
      oldPrice: 2990,
      currency: "RUB",
      rating: 4.8,
      reviews: 1200,
      imageUrl: "https://ir.ozone.ru/s3/multimedia-1-x/wc1000/7000000000.jpg",
      url: "https://www.ozon.ru/product/termos-stalnoy-3941676522/",
    });
  });

  it("never keeps a foreign link or image", () => {
    const [p] = normalizeRows("ozon", [{ ...row, url: "https://ozon.ru.evil.com/product/x-1/", images: [], imageUrl: "https://tracker.example/p.gif" }]);
    expect(p.url).toBe("https://www.ozon.ru/product/3941676522/");
    expect(p.imageUrl).toBeNull();
  });

  it("makes relative links absolute", () => {
    const [p] = normalizeRows("ozon", [{ ...row, url: "/product/termos-3941676522/" }]);
    expect(p.url).toBe("https://www.ozon.ru/product/termos-3941676522/");
  });
});

describe("helpers", () => {
  it("reads numbers the way shops print them", () => {
    expect(toNumber("12 990 ₽")).toBe(12990);
    expect(toNumber("4,8")).toBe(4.8);
    expect(toNumber({ value: 7 })).toBe(7);
    expect(toNumber("нет")).toBeNull();
    expect(toNumber(NaN)).toBeNull();
  });

  it("builds WB links on the Kazakhstan storefront and the Almaty CDN", () => {
    expect(wbProductUrl("37806216")).toBe("https://global.wildberries.ru/catalog/37806216/detail.aspx");
    expect(wbImageUrl("418367097")).toBe(
      "https://alm-basket-cdn-03.geobasket.net/vol4183/part418367/418367097/images/c516x688/1.webp",
    );
  });

  it("allows only marketplace CDNs for images", () => {
    for (const ok of [
      "https://basket-12.wbbasket.ru/vol1/part1/1/images/big/1.webp",
      "https://alm-basket-cdn-01.geobasket.net/vol1/x.webp",
      "https://ir.ozone.ru/s3/a.jpg",
      "https://cdn1.ozone.ru/s3/a.jpg",
      "https://resources.cdn-kaspi.kz/img/a.jpg",
    ]) {
      expect(isMarketplaceImage(ok)).toBe(true);
    }
    for (const bad of [
      "https://tracker.example/p.gif",
      "http://ir.ozone.ru/a.jpg",
      "https://ir.ozone.ru.evil.com/a.jpg",
      "https://a.b.geobasket.net/a.jpg",
      'https://ir.ozone.ru/a" onerror="x',
      42,
    ]) {
      expect(isMarketplaceImage(bad)).toBe(false);
    }
  });
});
