import { Bookmark, ExternalLink, Gift, Search, X } from "lucide-react";
import { ActionButton } from "@/components/action-form";
import { ProductSearch } from "@/components/product-strip";
import type { Locale } from "@/i18n";
import { productsExtra } from "@/i18n/extra/products";
import { formatMoney } from "@/lib/format";
import { MARKETPLACE_NAME } from "@/lib/products/links";
import type { ProductView } from "@/lib/products/types";
import { setProductSaved } from "../../product-actions";
import { Notebook } from "./notebook";

/** The Santa's own product search and the products they set aside. Nobody else sees either. */
export function SavedProducts({
  groupId,
  locale,
  saved,
}: {
  groupId: string;
  locale: Locale;
  saved: ProductView[];
}) {
  const x = productsExtra[locale];
  return (
    <Notebook title={x.searchTitle} icon={<Search />}>
      <p className="mt-2 mb-3 text-sm text-pine-800">{x.searchTextSanta}</p>
      <ProductSearch groupId={groupId} mode="santa" savedKeys={saved.map((p) => p.key)} />

      <h3 className="mt-6 flex items-center gap-2 font-display text-lg font-black text-pine-950">
        <Bookmark className="size-4 text-berry-500" aria-hidden />
        {x.savedTitle}
      </h3>
      <p className="mb-2 text-xs text-muted">{x.savedText}</p>
      {saved.length === 0 ? (
        <p className="text-sm text-pine-800">{x.savedEmpty}</p>
      ) : (
        <ul>
          {saved.map((p) => (
            <li key={p.key} className="flex items-center gap-3 border-b border-dotted border-pine-950/30 py-2.5 last:border-0">
              {p.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- marketplace CDN only (checked in the DB)
                <img src={p.imageUrl} alt="" referrerPolicy="no-referrer" loading="lazy" className="size-14 shrink-0 rounded-md object-cover" />
              ) : (
                <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-md bg-pine-50">
                  <Gift className="size-6 text-pine-700" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-sm font-semibold text-pine-950">{p.title}</p>
                <p className="rc-price text-berry-600">
                  {p.price !== null ? `${p.approx ? `${x.approx} ` : ""}${formatMoney(p.price, p.currency, locale)} · ` : ""}
                  {MARKETPLACE_NAME[p.marketplace]}
                </p>
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="rc-link mt-0.5">
                  <ExternalLink className="size-3.5" aria-hidden />
                  {x.open}
                </a>
              </div>
              <ActionButton action={setProductSaved.bind(null, groupId, p.key, false)} variant="ghost" size="sm" className="!px-2">
                <X className="size-4" aria-hidden />
                <span className="sr-only">{x.remove}</span>
              </ActionButton>
            </li>
          ))}
        </ul>
      )}
    </Notebook>
  );
}
