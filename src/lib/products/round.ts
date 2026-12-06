import type { ProductView } from "./types";

/** Products found for one liked card. */
export type RoundSource = { title: string; products: ProductView[] };

/** One card of the product round: a real product and the liked card it came from. */
export type RoundCard = { product: ProductView; because: string };

/**
 * Orders products for the swipe round: one from each liked card in turn, so
 * the deck does not start with six headphones in a row. Products within the
 * budget come first; pricier ones only after all of them. Each product shows
 * once, and keys in `skip` (already swiped, already in the wishlist) not at all.
 */
export function buildRound(sources: readonly RoundSource[], opts: { skip: ReadonlySet<string>; perSource: number }): RoundCard[] {
  const taken = new Set(opts.skip);
  const pick = (overBudget: boolean) =>
    sources.map((s) =>
      s.products
        .filter((p) => p.overBudget === overBudget && !opts.skip.has(p.key))
        .slice(0, opts.perSource)
        .map((product) => ({ product, because: s.title })),
    );

  const out: RoundCard[] = [];
  for (const lists of [pick(false), pick(true)]) {
    const longest = Math.max(0, ...lists.map((l) => l.length));
    for (let i = 0; i < longest; i++) {
      for (const list of lists) {
        const card = list[i];
        if (card && !taken.has(card.product.key)) {
          taken.add(card.product.key);
          out.push(card);
        }
      }
    }
  }
  return out;
}
