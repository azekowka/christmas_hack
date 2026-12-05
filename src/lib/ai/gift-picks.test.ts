import { describe, expect, it } from "vitest";
import { pickGifts, type Recipient } from "./gift-picks";

const recipient: Recipient = { budget: 10000, currency: "KZT", items: [{ title: "Настолка", comment: null }], interests: "кофе", sizes: null, dontGift: "свечи", liked: ["★ Колонка"], disliked: [] };

const client = (...responses: object[]) => {
  const calls: unknown[] = [];
  const c = { beta: { messages: { create: async (req: unknown) => (calls.push(req), responses.shift()) } } };
  return { c: c as never, calls };
};

const save = (picks: object[]) => ({
  stop_reason: "tool_use",
  content: [{ type: "text", text: "нашёл" }, { type: "tool_use", id: "t1", name: "save_picks", input: { picks } }],
});

const wbFetcher = (async (url: string) => {
  if (!url.startsWith("https://basket-01.")) return new Response("", { status: 404 });
  if (url.endsWith("card.json")) return new Response(JSON.stringify({ imt_name: "Турка медная", media: { photo_count: 1 } }));
  return new Response(JSON.stringify([{ price: { RUB: 250000 } }]));
}) as typeof fetch;

describe("pickGifts", () => {
  it("keeps only real Kaspi/WB product links and enriches WB from the CDN", async () => {
    const { c, calls } = client(
      save([
        { url: "https://www.wildberries.ru/catalog/1234567/detail.aspx", title: "турка", why: "любит кофе", price: 2000 },
        { url: "https://kaspi.kz/shop/p/igra-karkasson-100200300/", title: "Каркассон", why: "просил настолку", price: 9990 },
        { url: "https://evil.example/catalog/1234567/detail.aspx", title: "фишинг", why: "x", price: 1 },
        { url: "https://kaspi.kz/shop/search/?text=igra", title: "поиск", why: "x", price: null },
        { url: "https://www.wildberries.ru/catalog/1234567/detail.aspx?size=2", title: "дубль", why: "x", price: null },
      ]),
    );
    const picks = await pickGifts(recipient, c, wbFetcher);
    expect(picks).toEqual([
      {
        url: "https://www.wildberries.ru/catalog/1234567/detail.aspx",
        shop: "wb",
        why: "любит кофе",
        title: "Турка медная",
        imageUrl: "https://basket-01.wbbasket.ru/vol12/part1234/1234567/images/big/1.webp",
        price: 2500,
        currency: "RUB",
      },
      { url: "https://kaspi.kz/shop/p/igra-karkasson-100200300/", shop: "kaspi", why: "просил настолку", title: "Каркассон", imageUrl: null, price: 9990, currency: "KZT" },
    ]);
    const req = calls[0] as { tools: { type?: string; allowed_domains?: string[] }[] };
    expect(req.tools[0]).toMatchObject({ type: "web_search_20260209", allowed_domains: ["kaspi.kz", "wildberries.ru", "wildberries.kz"] });
  });

  it("continues a paused turn and fails loudly on refusal or no answer", async () => {
    const paused = { stop_reason: "pause_turn", content: [{ type: "server_tool_use", id: "s1", name: "web_search", input: {} }] };
    const { c, calls } = client(paused, save([]));
    expect(await pickGifts(recipient, c, wbFetcher)).toEqual([]);
    expect(calls).toHaveLength(2);

    await expect(pickGifts(recipient, client({ stop_reason: "refusal", content: [] }).c)).rejects.toThrow("picks_refused");
    await expect(pickGifts(recipient, client({ stop_reason: "end_turn", content: [{ type: "text", text: "не нашёл" }] }).c)).rejects.toThrow("picks_empty");
  });
});
