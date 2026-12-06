import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* env may come from the shell */
}
const ADMIN_DB = process.env.ADMIN_DATABASE_URL;

// A recipient must not be able to put a tracking pixel in front of their Santa.
describe.skipIf(process.env.RUN_DB_TESTS !== "1" || !ADMIN_DB)("wishlist item images", () => {
  let pg: Client;
  beforeAll(async () => {
    pg = new Client({ connectionString: ADMIN_DB });
    await pg.connect();
  });
  afterAll(() => pg?.end());

  // the check constraint runs before the foreign keys, so random ids are enough to tell them apart
  const insert = (image: string) =>
    pg
      .query(`insert into public.wishlist_items (group_id, user_id, title, image_url) values ($1, $2, 'x', $3)`, [randomUUID(), randomUUID(), image])
      .then(() => "ok", (e: { code: string }) => e.code);

  it("accepts marketplace CDN images only", async () => {
    expect(await insert("https://basket-12.wbbasket.ru/vol1804/part180445/180445466/images/big/1.webp")).toBe("23503");
    expect(await insert("https://resources.cdn-kaspi.kz/img/m/p/abc.jpg")).toBe("23503");
    // product search: WB regional CDN and Ozon images
    expect(await insert("https://alm-basket-cdn-04.geobasket.net/vol4183/part418367/418367097/images/c516x688/1.webp")).toBe("23503");
    expect(await insert("https://ir.ozone.ru/s3/multimedia-1-x/wc1000/7000000000.jpg")).toBe("23503");
    expect(await insert("https://cdn1.ozone.ru/s3/multimedia-x/7000.jpg")).toBe("23503");
    for (const bad of [
      "https://tracker.example/pixel.gif",
      "http://basket-12.wbbasket.ru/x.webp",
      "https://basket-12.wbbasket.ru.evil.com/x.webp",
      "https://resources.cdn-kaspi.kz.evil.com/x.jpg",
      "https://evil.geobasket.net.evil.com/x.jpg",
      "https://a.b.geobasket.net/x.jpg",
      "https://ir.ozone.ru.evil.com/x.jpg",
    ]) {
      expect(await insert(bad)).toBe("23514");
    }
  });
});
