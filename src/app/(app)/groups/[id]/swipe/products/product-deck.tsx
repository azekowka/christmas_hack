"use client";

import clsx from "clsx";
import { ExternalLink, Gift, Heart, Loader2, RotateCcw, ShoppingBag, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { addProductToWishlist, setProductSaved } from "@/app/(app)/groups/product-actions";
import { Alert, Button, EmptyState, Label9, LinkButton, Sticker } from "@/components/ui";
import { fmt, toIntlLocale } from "@/i18n";
import { useT } from "@/i18n/client";
import { productsExtra } from "@/i18n/extra/products";
import { formatMoney } from "@/lib/format";
import { MARKETPLACE_NAME } from "@/lib/products/links";
import { buildRound, type RoundCard } from "@/lib/products/round";
import type { ProductSearchResult, ProductView } from "@/lib/products/types";
import "@/components/product-strip.css";
import "../swipe.css";
import "./product-deck.css";

/**
 * What to find products for: a liked card or an AI idea. `title` is shown on
 * the card ("because you liked…"), `query` goes to the shops, `budget` caps the
 * price (an idea's max; the group budget when absent).
 */
export type RoundSource = { title: string; query: string; kind: "like" | "idea"; budget?: number | null };

/** "wishlist": my own likes, right adds to my wishlist. "santa": my recipient's likes and ideas, right sets aside for them. */
export type RoundMode = "wishlist" | "santa";

type Direction = "left" | "right";

const SWIPE_X = 110;
const EXIT_MS = 220;
const POLL_MS = 3000;
const MAX_POLLS = 30;
/** Cached products come back at once; a live search can take a minute, so the deck opens without waiting for it. */
const FIRST_WAIT_MS = 5000;
const SEEN_CAP = 600;

const seenKey = (groupId: string, mode: RoundMode) => `product-round:${mode}:${groupId}`;

function readSeen(groupId: string, mode: RoundMode): Set<string> {
  try {
    const raw = window.localStorage.getItem(seenKey(groupId, mode));
    const list: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list.filter((k): k is string => typeof k === "string") : []);
  } catch {
    return new Set();
  }
}

function writeSeen(groupId: string, mode: RoundMode, seen: Set<string>) {
  try {
    window.localStorage.setItem(seenKey(groupId, mode), JSON.stringify([...seen].slice(-SEEN_CAP)));
  } catch {
    // private mode or storage full: the round simply forgets what was seen
  }
}

type DeckProps = {
  groupId: string;
  mode: RoundMode;
  sources: RoundSource[];
  /** Products already taken (in my wishlist, or set aside), left out of the deck. */
  takenUrls: string[];
  takenKeys: string[];
};

/**
 * The product round: real products one at a time. Right takes the product
 * (my wishlist, or set aside for my recipient), left skips; both are
 * remembered in this browser so a second visit shows what is new.
 * "Start over" forgets that and remounts.
 */
export function ProductDeck(props: DeckProps) {
  const [round, setRound] = useState(0);
  return <Round key={round} {...props} onStartOver={() => setRound((r) => r + 1)} />;
}

function Round({ groupId, mode, sources, takenUrls, takenKeys, onStartOver }: DeckProps & { onStartOver: () => void }) {
  const { t, locale } = useT();
  const x = productsExtra[locale];
  const santa = mode === "santa";
  const backHref = santa ? `/groups/${groupId}/recipient` : `/groups/${groupId}/wishlist`;
  // Taking a product revalidates the page, so the props arrive again as new
  // arrays: the search runs on their content, and reads the latest through refs.
  const sourcesKey = JSON.stringify(sources);
  const sourcesRef = useRef(sources);
  const takenRef = useRef({ urls: takenUrls, keys: takenKeys });
  const labelRef = useRef((s: RoundSource) => s.title);
  useEffect(() => {
    sourcesRef.current = sources;
    takenRef.current = { urls: takenUrls, keys: takenKeys };
    labelRef.current = (s) =>
      fmt(s.kind === "idea" ? x.roundBecauseIdea : santa ? x.roundBecauseTheirs : x.roundBecause, { title: s.title });
  });

  const [queue, setQueue] = useState<RoundCard[]>([]);
  const [released, setReleased] = useState(false);
  const [settledAll, setSettledAll] = useState(sources.length === 0);
  const [added, setAdded] = useState(0);
  const [exit, setExit] = useState<Direction | null>(null);
  const [drag, setDrag] = useState({ x: 0, active: false });
  const [settled, setSettled] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [initialSeen] = useState(() => readSeen(groupId, mode));
  const [seenCount, setSeenCount] = useState(initialSeen.size);

  const queueRef = useRef<RoundCard[]>([]);
  const results = useRef(new Map<string, { products: ProductView[]; done: boolean }>());
  const releasedRef = useRef(false);
  const seen = useRef(initialSeen);
  const busy = useRef(false);
  const start = useRef<{ x: number; id: number } | null>(null);
  const reducedMotion = useRef(false);

  useEffect(() => {
    reducedMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  /** Adds products that are not on the deck yet to its end: the card in front never changes under the finger. */
  const flush = useCallback((force = false) => {
    const sources = sourcesRef.current;
    const all = sources.every((s) => results.current.get(s.query)?.done);
    if (all) setSettledAll(true);
    if (!releasedRef.current) {
      if (!all && !force) return;
      releasedRef.current = true;
      setReleased(true);
    }
    const takenUrls = new Set(takenRef.current.urls);
    const skip = new Set([...seen.current, ...takenRef.current.keys, ...queueRef.current.map((c) => c.product.key)]);
    const next = buildRound(
      sources.map((s) => ({
        title: labelRef.current(s),
        products: (results.current.get(s.query)?.products ?? []).filter((p) => !takenUrls.has(p.url)),
      })),
      { skip, perSource: Infinity },
    );
    if (next.length) {
      queueRef.current = [...queueRef.current, ...next];
      setQueue(queueRef.current);
    }
  }, []);

  useEffect(() => {
    const sources = JSON.parse(sourcesKey) as RoundSource[];
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];

    const load = async (source: RoundSource, polls = 0): Promise<void> => {
      let data: ProductSearchResult | null = null;
      try {
        const res = await fetch(`/api/groups/${groupId}/products`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: source.query, budget: source.budget ?? null }),
        });
        data = res.ok ? ((await res.json().catch(() => null)) as ProductSearchResult | null) : null;
      } catch {
        data = null;
      }
      if (cancelled) return;
      const again = Boolean(data?.pending) && polls < MAX_POLLS;
      results.current.set(source.query, { products: data?.products ?? [], done: !again });
      flush();
      if (again) timers.push(setTimeout(() => void load(source, polls + 1), POLL_MS));
    };

    for (const source of sources) void load(source);
    timers.push(setTimeout(() => !cancelled && flush(true), FIRST_WAIT_MS));
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [flush, groupId, sourcesKey]);

  const swipe = useCallback(
    (direction: Direction) => {
      const card = queueRef.current[0];
      if (!card || busy.current) return;
      busy.current = true;
      setError(null);
      setSettled(card.product.key);
      setExit(direction);

      seen.current.add(card.product.key);
      writeSeen(groupId, mode, seen.current);
      setSeenCount(seen.current.size);
      if (direction === "right") {
        const take = mode === "santa" ? setProductSaved(groupId, card.product.key, true) : addProductToWishlist(groupId, card.product.key);
        take
          .then((res) => (res?.error ? setError(res.error) : setAdded((n) => n + 1)))
          .catch(() => setError(t.errors.unknown));
      }

      setTimeout(
        () => {
          queueRef.current = queueRef.current.slice(1);
          setQueue(queueRef.current);
          setExit(null);
          setDrag({ x: 0, active: false });
          busy.current = false;
        },
        reducedMotion.current ? 0 : EXIT_MS,
      );
    },
    [groupId, mode, t],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "ArrowRight") swipe("right");
      else if (e.key === "ArrowLeft") swipe("left");
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [swipe]);

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (busy.current || (e.pointerType === "mouse" && e.button !== 0)) return;
    // a tap on the shop link opens it instead of starting a drag
    if (e.target instanceof Element && e.target.closest("a")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, id: e.pointerId };
    if (queueRef.current[0]) setSettled(queueRef.current[0].product.key);
    setDrag({ x: 0, active: true });
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!start.current || start.current.id !== e.pointerId) return;
    setDrag({ x: e.clientX - start.current.x, active: true });
  }

  function onPointerEnd(e: PointerEvent<HTMLDivElement>) {
    if (!start.current || start.current.id !== e.pointerId) return;
    start.current = null;
    if (drag.x > SWIPE_X) swipe("right");
    else if (drag.x < -SWIPE_X) swipe("left");
    else setDrag({ x: 0, active: false });
  }

  const startOver = () => {
    writeSeen(groupId, mode, new Set());
    onStartOver();
  };

  const top = queue[0];
  const behind = queue.slice(1, 3);
  const transform = exit
    ? { right: "translate(125%, 6%) rotate(30deg)", left: "translate(-125%, 6%) rotate(-30deg)" }[exit]
    : `translate(${drag.x * 0.55}px, 0) rotate(${drag.x * 0.09}deg)`;
  const yesLevel = exit === "right" ? 1 : Math.max(0, Math.min(1, drag.x / (SWIPE_X * 0.65)));
  const noLevel = exit === "left" ? 1 : Math.max(0, Math.min(1, -drag.x / (SWIPE_X * 0.65)));

  if (sources.length === 0) {
    return (
      <div className="mat sw-mat w-full">
        <div className="sw-empty">
          <EmptyState icon={<Gift />} title={santa ? x.santaRoundNoSources : x.roundNoLikes}>
            <LinkButton href={santa ? backHref : `/groups/${groupId}/swipe`} variant="primary">
              {santa ? x.roundToRecipient : x.roundToDeck}
            </LinkButton>
          </EmptyState>
        </div>
      </div>
    );
  }

  return (
    <div className="mat sw-mat w-full">
      {error ? (
        <Alert tone="error" className="mt-3">
          {error}
        </Alert>
      ) : null}

      {!released ? (
        <div className="sw-deck pd-wait" aria-busy="true">
          <span aria-hidden className="twine" />
          <div className="sw-card" data-k="0">
            <div className="tag sw-tag pd-ghost">
              <Loader2 className="size-7 animate-spin" aria-hidden />
              <p>{x.roundLoading}</p>
            </div>
          </div>
        </div>
      ) : top ? (
        <div className="sw-deck">
          <span aria-hidden className="twine" />
          {[...behind].reverse().map((card, i) => (
            <div key={card.product.key} aria-hidden data-k={behind.length - i} className="sw-card">
              <ProductTag card={card} />
            </div>
          ))}
          <div
            key={top.product.key}
            role="group"
            aria-roledescription="card"
            aria-label={top.product.title}
            data-k="0"
            className={clsx("sw-card", settled !== top.product.key && "sw-settle")}
            style={{
              transform,
              opacity: exit ? 0 : 1,
              transition: drag.active && !exit ? "none" : `transform ${EXIT_MS}ms var(--ease-out), opacity ${EXIT_MS}ms`,
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
          >
            <ProductTag card={top} />
            <span aria-hidden className="sw-mark like" style={{ opacity: yesLevel }}>
              {santa ? x.santaYes : x.roundYes}
            </span>
            <span aria-hidden className="sw-mark nope" style={{ opacity: noLevel }}>
              {x.roundNo}
            </span>
          </div>
        </div>
      ) : (
        <div className="sw-empty">
          <span aria-hidden className="tape" style={{ top: -9, left: "calc(50% - 32px)", "--r": "-3deg" } as CSSProperties} />
          {settledAll ? (
            <EmptyState icon={<ShoppingBag />} title={x.roundEmpty} text={santa ? x.santaRoundEmptyText : x.roundEmptyText} />
          ) : (
            <EmptyState icon={<Loader2 className="animate-spin" />} title={x.roundLoading} />
          )}
          <div className="mt-2 grid gap-2">
            <LinkButton href={backHref} variant="primary">
              {santa ? x.roundToRecipient : x.roundToWishlist}
            </LinkButton>
            {santa ? null : (
              <LinkButton href={`/groups/${groupId}/swipe`} variant="secondary">
                {x.roundToDeck}
              </LinkButton>
            )}
            {seenCount > 0 ? (
              <Button type="button" variant="ghost" onClick={startOver}>
                <RotateCcw className="size-4" aria-hidden />
                {x.roundAgain}
              </Button>
            ) : null}
          </div>
        </div>
      )}

      {released && top ? (
        <div className="sw-keys pd-keys">
          <Key label={x.roundNo}>
            <button
              type="button"
              onClick={() => swipe("left")}
              aria-label={x.roundSkip}
              className="sticker sw-stk"
              style={{ "--c": "var(--color-berry-500)", "--r": "-6deg" } as CSSProperties}
            >
              <X />
            </button>
          </Key>
          <Key label={x.open}>
            <a
              href={top.product.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${x.open}: ${top.product.title}`}
              className="sticker sw-stk sw-stk-un pd-open"
              style={{ "--c": "var(--color-card)", "--r": "4deg" } as CSSProperties}
            >
              <ExternalLink />
            </a>
          </Key>
          <Key label={santa ? x.santaYes : x.roundYes}>
            <button
              type="button"
              onClick={() => swipe("right")}
              aria-label={santa ? x.save : x.toWishlist}
              className="sticker sw-stk"
              style={{ "--c": "#1f8a63", "--r": "-3deg" } as CSSProperties}
            >
              <Heart />
            </button>
          </Key>
        </div>
      ) : null}

      {released && top ? (
        <div className="sw-foot">
          <Sticker color="var(--color-card)" rotate={-6} className="sw-count">
            <span>
              <b>{queue.length}</b>
              <small>{x.roundLeft}</small>
            </span>
          </Sticker>
          <LinkButton href={backHref} variant="secondary" size="sm">
            {santa ? x.roundToRecipient : x.roundToWishlist}
          </LinkButton>
          <Sticker color="var(--color-tang)" rotate={5} className="sw-count">
            <span>
              <b>{added}</b>
              <small>{santa ? x.santaAdded : x.roundAdded}</small>
            </span>
          </Sticker>
        </div>
      ) : null}
    </div>
  );
}

/** A gift tag with a real product: its photo pinned on kraft, then price and title. */
function ProductTag({ card }: { card: RoundCard }) {
  const { locale } = useT();
  const x = productsExtra[locale];
  const p = card.product;
  const discount = p.price && p.oldPrice && p.oldPrice > p.price ? Math.floor((1 - p.price / p.oldPrice) * 100) : null;
  const number = new Intl.NumberFormat(toIntlLocale(locale), { maximumFractionDigits: 1 });

  return (
    <div className="tag sw-tag">
      <div className="sw-art pd-art">
        {p.imageUrl ? (
          <span className="pd-frame">
            {/* eslint-disable-next-line @next/next/no-img-element -- marketplace CDN only (checked on the server and in the DB) */}
            <img className="pd-photo" src={p.imageUrl} alt="" referrerPolicy="no-referrer" draggable={false} />
          </span>
        ) : (
          <Gift className="pd-nophoto" aria-hidden />
        )}
        <span className={`ps-mp ps-mp-${p.marketplace}`}>{MARKETPLACE_NAME[p.marketplace]}</span>
        {discount && discount > 0 ? <span className="ps-off">−{discount}%</span> : null}
      </div>
      <div className="sw-tx">
        <Label9 className="sw-cat pd-because">{card.because}</Label9>
        <p className="sw-title pd-title">{p.title}</p>
        <p className="pd-meta">
          {p.price !== null ? (
            <span className="sw-price">
              {p.approx ? `${x.approx} ` : ""}
              {formatMoney(p.price, p.currency, locale)}
            </span>
          ) : null}
          {p.price !== null && p.oldPrice ? <s className="pd-old">{formatMoney(p.oldPrice, p.currency, locale)}</s> : null}
          {p.rating ? <span className="pd-rating">★ {number.format(p.rating)}</span> : null}
        </p>
        {p.overBudget ? <p className="ps-over">{x.overBudget}</p> : null}
      </div>
    </div>
  );
}

function Key({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="sw-key">
      {children}
      <span aria-hidden>{label}</span>
    </div>
  );
}
