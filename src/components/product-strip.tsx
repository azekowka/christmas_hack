"use client";

import { Bookmark, BookmarkCheck, Check, ChevronDown, ExternalLink, Gift, Loader2, Plus, Search, ShoppingBag } from "lucide-react";
import { useEffect, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { addProductToWishlist, setProductSaved } from "@/app/(app)/groups/product-actions";
import { Button, Input } from "@/components/ui";
import { toIntlLocale } from "@/i18n";
import { useT } from "@/i18n/client";
import { productsExtra } from "@/i18n/extra/products";
import { formatMoney } from "@/lib/format";
import { MARKETPLACE_NAME, marketplaceSearchLink } from "@/lib/products/links";
import { PRODUCT_MARKETPLACES, type ProductSearchResult, type ProductView } from "@/lib/products/types";
import "./product-strip.css";

/** "wishlist": I add products to my own wishlist. "santa": I set them aside for my recipient. */
export type StripMode = "wishlist" | "santa";

const POLL_MS = 3000;
const MAX_POLLS = 40; // about two minutes: an Apify run rarely takes longer

type SearchState =
  | { status: "idle" }
  | { status: "loading"; result?: ProductSearchResult }
  | { status: "done"; result: ProductSearchResult; stalled?: boolean }
  | { status: "error"; message?: string };

/** Asks the server for products and keeps asking while a new search is still running on the shops. */
function useProductSearch(groupId: string, query: string, budget: number | null | undefined, enabled: boolean) {
  const [state, setState] = useState<SearchState>(enabled ? { status: "loading" } : { status: "idle" });

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let polls = 0;
    const run = async () => {
      try {
        const res = await fetch(`/api/groups/${groupId}/products`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query, budget: budget ?? null }),
        });
        const data = (await res.json().catch(() => ({}))) as ProductSearchResult & { error?: string };
        if (cancelled) return;
        if (!res.ok) return setState({ status: "error", message: data.error });
        if (data.pending && polls < MAX_POLLS) {
          polls += 1;
          setState({ status: "loading", result: data });
          timer = setTimeout(run, POLL_MS);
        } else {
          setState({ status: "done", result: data, stalled: data.pending });
        }
      } catch {
        if (!cancelled) setState({ status: "error" });
      }
    };
    void run();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [enabled, groupId, query, budget]);

  return [state, setState] as const;
}

export function ProductStrip({
  groupId,
  query,
  budget,
  mode,
  savedKeys = [],
  heading,
  autoLoad = false,
}: {
  groupId: string;
  query: string;
  /** Upper price in the group currency (an idea's max); defaults to the group budget. */
  budget?: number | null;
  mode: StripMode;
  savedKeys?: string[];
  /** When set, the strip starts folded under this heading with a show/hide toggle. */
  heading?: ReactNode;
  autoLoad?: boolean;
}) {
  const { locale } = useT();
  const x = productsExtra[locale];
  const [open, setOpen] = useState(autoLoad || !heading);
  const [state, setState] = useProductSearch(groupId, query, budget, open);

  const toggle = () => {
    if (!open && state.status === "idle") setState({ status: "loading" });
    setOpen(!open);
  };

  return (
    <div className="ps">
      {heading ? (
        <button type="button" className="ps-head" aria-expanded={open} onClick={toggle}>
          <span className="min-w-0 flex-1 text-left">{heading}</span>
          <span className="ps-toggle">
            <ShoppingBag className="size-3.5" aria-hidden />
            {open ? x.hide : x.show}
            <ChevronDown className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
          </span>
        </button>
      ) : null}
      {open ? <StripBody groupId={groupId} query={query} mode={mode} savedKeys={savedKeys} state={state} /> : null}
    </div>
  );
}

function StripBody({
  groupId,
  query,
  mode,
  savedKeys,
  state,
}: {
  groupId: string;
  query: string;
  mode: StripMode;
  savedKeys: string[];
  state: SearchState;
}) {
  const { locale } = useT();
  const x = productsExtra[locale];
  const result = state.status === "loading" || state.status === "done" ? state.result : undefined;
  const products = result?.products ?? [];
  const states = Object.values(result?.marketplaces ?? {});
  const searching = state.status === "loading";

  let note: string | null = null;
  if (state.status === "error") note = state.message ?? x.error;
  else if (searching) note = products.length ? x.searchingLong : null;
  else if (state.status === "done" && state.stalled) note = x.searchingLong;
  // with cards on screen, a shop that could not search is not worth a warning
  else if (!products.length && states.includes("limited")) note = x.limited;
  else if (!products.length && states.includes("error")) note = x.failed;
  else if (state.status === "done" && !products.length) note = x.empty;

  return (
    <div className="ps-body-wrap">
      {searching && !products.length ? (
        <div className="ps-row" aria-busy="true" aria-label={x.searching}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="ps-card ps-skeleton" aria-hidden />
          ))}
        </div>
      ) : null}
      {products.length ? (
        <ul className="ps-row">
          {products.map((p) => (
            <ProductCard key={p.key} groupId={groupId} product={p} mode={mode} initiallySaved={savedKeys.includes(p.key)} />
          ))}
        </ul>
      ) : null}
      {note || searching ? (
        <p className="ps-note" role="status">
          {searching ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
          {note ?? x.searching}
        </p>
      ) : null}
      <p className="ps-also">
        {x.alsoOn}
        {PRODUCT_MARKETPLACES.map((mp) => (
          <a key={mp} href={marketplaceSearchLink(mp, query)} target="_blank" rel="noopener noreferrer">
            {MARKETPLACE_NAME[mp]}
            <ExternalLink className="size-3" aria-hidden />
          </a>
        ))}
      </p>
    </div>
  );
}

function ProductCard({
  groupId,
  product: p,
  mode,
  initiallySaved,
}: {
  groupId: string;
  product: ProductView;
  mode: StripMode;
  initiallySaved: boolean;
}) {
  const { locale } = useT();
  const x = productsExtra[locale];
  const [done, setDone] = useState(mode === "santa" ? initiallySaved : false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const discount = p.price && p.oldPrice && p.oldPrice > p.price ? Math.floor((1 - p.price / p.oldPrice) * 100) : null;
  const number = new Intl.NumberFormat(toIntlLocale(locale), { maximumFractionDigits: 1 });

  const act = () => {
    setError(null);
    start(async () => {
      const res =
        mode === "wishlist" ? await addProductToWishlist(groupId, p.key) : await setProductSaved(groupId, p.key, !done);
      if (res.error) setError(res.error);
      else setDone(mode === "wishlist" ? true : !done);
    });
  };

  return (
    <li className="ps-card">
      <a href={p.url} target="_blank" rel="noopener noreferrer" className="ps-media" title={p.title}>
        {p.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- marketplace CDN only (checked on the server and in the DB)
          <img src={p.imageUrl} alt="" referrerPolicy="no-referrer" loading="lazy" />
        ) : (
          <Gift className="size-8 text-pine-700" aria-hidden />
        )}
        <span className={`ps-mp ps-mp-${p.marketplace}`}>{MARKETPLACE_NAME[p.marketplace]}</span>
        {discount && discount > 0 ? <span className="ps-off">−{discount}%</span> : null}
      </a>
      <div className="ps-info">
        {p.price !== null ? (
          <p className="ps-price">
            {p.approx ? `${x.approx}\u00a0` : ""}
            {formatMoney(p.price, p.currency, locale)}
          </p>
        ) : null}
        {p.price !== null && p.oldPrice ? <p className="ps-old">{formatMoney(p.oldPrice, p.currency, locale)}</p> : null}
        {p.overBudget ? <p className="ps-over">{x.overBudget}</p> : null}
        <a href={p.url} target="_blank" rel="noopener noreferrer" className="ps-title">
          {p.title}
        </a>
        {p.rating ? (
          <p className="ps-rating">
            ★ {number.format(p.rating)}
            {p.reviews ? ` · ${number.format(p.reviews)} ${x.reviews}` : ""}
          </p>
        ) : null}
        <div className="ps-acts">
          <Button
            type="button"
            size="sm"
            variant={done ? "ghost" : "secondary"}
            className="flex-1 !px-2"
            onClick={act}
            disabled={pending || (mode === "wishlist" && done)}
            aria-pressed={mode === "santa" ? done : undefined}
          >
            {pending ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : mode === "wishlist" ? (
              done ? <Check className="size-3.5" aria-hidden /> : <Plus className="size-3.5" aria-hidden />
            ) : done ? (
              <BookmarkCheck className="size-3.5" aria-hidden />
            ) : (
              <Bookmark className="size-3.5" aria-hidden />
            )}
            {mode === "wishlist" ? (done ? x.inWishlist : x.toWishlist) : done ? x.saved : x.save}
          </Button>
          <a href={p.url} target="_blank" rel="noopener noreferrer" className="ps-open" aria-label={`${x.open}: ${p.title}`}>
            <ExternalLink className="size-4" aria-hidden />
          </a>
        </div>
        {error ? <p className="ps-err">{error}</p> : null}
      </div>
    </li>
  );
}

/** A search box over Wildberries and Ozon: results appear right below it. */
export function ProductSearch({
  groupId,
  mode,
  savedKeys,
  placeholder,
}: {
  groupId: string;
  mode: StripMode;
  savedKeys?: string[];
  placeholder?: string;
}) {
  const { locale } = useT();
  const x = productsExtra[locale];
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = draft.trim();
    if (q.length >= 2) setQuery(q);
  };

  return (
    <div>
      <form onSubmit={submit} className="flex gap-2" role="search">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={placeholder ?? x.searchPlaceholder}
          maxLength={120}
          enterKeyHint="search"
          aria-label={x.searchTitle}
        />
        <Button type="submit" variant="secondary" disabled={draft.trim().length < 2}>
          <Search className="size-4" aria-hidden />
          <span className="max-sm:sr-only">{x.searchButton}</span>
        </Button>
      </form>
      {query ? <ProductStrip key={query} groupId={groupId} query={query} mode={mode} savedKeys={savedKeys} autoLoad /> : null}
    </div>
  );
}
