"use client";

import clsx from "clsx";
import { Gift, Heart, Loader2, ShoppingBag, Star, Undo2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { Alert, Badge, Button, EmptyState, Label9, LinkButton, Sticker } from "@/components/ui";
import { fmt } from "@/i18n";
import { useT } from "@/i18n/client";
import { giftsExtra } from "@/i18n/extra/gifts";
import { productsExtra } from "@/i18n/extra/products";
import { mergeAiCards, reorderQueue, VERDICT_WEIGHT } from "@/lib/gifts/deck";
import type { GiftCard, GiftCategory, SwipeVerdict } from "@/lib/gifts/types";
import { recordSwipe, undoSwipe } from "../../gift-actions";
import { CategoryIcon, giftArtStyle } from "./gift-art";
import "./swipe.css";

type AiCardsResponse = { ok: true; data: GiftCard[] } | { ok: false; error: string };

type Weights = Partial<Record<GiftCategory, number>>;
type Direction = "left" | "right" | "up";

const DIRECTION: Record<SwipeVerdict, Direction> = { like: "right", dislike: "left", superlike: "up" };
const SWIPE_X = 110;
const SWIPE_Y = 120;
const EXIT_MS = 220;
/** AI refills per visit: enough to keep going, bounded so a stuck tab cannot burn the key. */
const MAX_AI_CALLS = 6;

type Props = {
  groupId: string;
  initialDeck: GiftCard[];
  initialWeights: Weights;
  initialRecent: string[];
  initialSeen: number;
  initialLikes: number;
  aiEnabled: boolean;
};

export function SwipeDeck(props: Props) {
  const { t, locale } = useT();
  const x = giftsExtra[locale];
  const { groupId, aiEnabled } = props;

  const [queue, setQueue] = useState(() =>
    reorderQueue(props.initialDeck, props.initialWeights, props.initialRecent),
  );
  const [weights, setWeights] = useState(props.initialWeights);
  const [recent, setRecent] = useState(props.initialRecent);
  const [history, setHistory] = useState<{ card: GiftCard; verdict: SwipeVerdict }[]>([]);
  const [seen, setSeen] = useState(props.initialSeen);
  const [likes, setLikes] = useState(props.initialLikes);
  const [exit, setExit] = useState<Direction | null>(null);
  const [drag, setDrag] = useState({ x: 0, y: 0, active: false });
  /** The key of the card that has finished swinging in (a new top card swings in on its twine). */
  const [settled, setSettled] = useState<string | null>(null);
  const [ai, setAi] = useState<{ status: "idle" | "loading" | "added" | "error"; message?: string }>({
    status: "idle",
  });
  const [error, setError] = useState<string | null>(null);

  const busy = useRef(false);
  const aiCalls = useRef(0);
  const aiLoading = useRef(false);
  const queueRef = useRef(queue);
  const historyRef = useRef(history);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const reducedMotion = useRef(false);

  useEffect(() => {
    queueRef.current = queue;
    historyRef.current = history;
  });

  useEffect(() => {
    reducedMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  useEffect(() => {
    if (ai.status !== "added") return;
    const timer = setTimeout(() => setAi({ status: "idle" }), 3500);
    return () => clearTimeout(timer);
  }, [ai.status]);

  const fetchAi = useCallback(async () => {
    if (!aiEnabled || aiLoading.current || aiCalls.current >= MAX_AI_CALLS) return;
    aiLoading.current = true;
    aiCalls.current += 1;
    setAi({ status: "loading" });
    const titles = [...queueRef.current, ...historyRef.current.map((h) => h.card)].map((c) => c.title).slice(0, 150);
    try {
      // A route handler, not a server action: actions run one at a time and would hold back swipes.
      const response = await fetch(`/api/groups/${groupId}/gift-cards`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ queuedTitles: titles }),
      });
      const result = (await response.json().catch(() => null)) as AiCardsResponse | null;
      if (!result || !result.ok) {
        setAi({ status: "error", message: result?.error ?? t.gifts.aiErrors.ai_failed });
        return;
      }
      const merged = mergeAiCards(queueRef.current, result.data);
      queueRef.current = merged;
      setQueue(merged);
      setAi(result.data.length > 0 ? { status: "added" } : { status: "idle" });
    } catch {
      setAi({ status: "error", message: t.gifts.aiErrors.ai_failed });
    } finally {
      aiLoading.current = false;
    }
  }, [aiEnabled, groupId, t]);

  const swipe = useCallback(
    (verdict: SwipeVerdict) => {
      const card = queueRef.current[0];
      if (!card || busy.current) return;
      busy.current = true;
      setError(null);
      setSettled(card.key);
      setExit(DIRECTION[verdict]);

      recordSwipe(groupId, card, verdict)
        .then((res) => {
          if (res.error) setError(res.error);
        })
        .catch(() => setError(t.errors.unknown));

      const nextWeights = { ...weights, [card.category]: (weights[card.category] ?? 0) + VERDICT_WEIGHT[verdict] };
      const nextRecent = [...recent, card.category].slice(-2);
      const sessionSwipes = historyRef.current.length + 1;
      // Counted now: state updaters run later, during render, so they cannot report it back.
      const remaining = queueRef.current.length - 1;

      setTimeout(
        () => {
          // The ref is set now, not after render: a held arrow key must not swipe the same card twice.
          const nextQueue = reorderQueue(
            queueRef.current.filter((c) => c.key !== card.key),
            nextWeights,
            nextRecent,
          );
          queueRef.current = nextQueue;
          setQueue(nextQueue);
          setWeights(nextWeights);
          setRecent(nextRecent);
          setHistory((h) => [...h, { card, verdict }]);
          setSeen((s) => s + 1);
          if (verdict !== "dislike") setLikes((l) => l + 1);
          setExit(null);
          setDrag({ x: 0, y: 0, active: false });
          busy.current = false;
          // Personal cards early (after a few swipes) and whenever the deck runs low.
          if (remaining <= 4 || (sessionSwipes === 6 && aiCalls.current === 0)) void fetchAi();
        },
        reducedMotion.current ? 0 : EXIT_MS,
      );
    },
    [fetchAi, groupId, recent, t, weights],
  );

  const undo = useCallback(() => {
    const last = historyRef.current.at(-1);
    if (!last || busy.current) return;
    const nextHistory = historyRef.current.slice(0, -1);
    const nextQueue = [last.card, ...queueRef.current.filter((c) => c.key !== last.card.key)];
    historyRef.current = nextHistory;
    queueRef.current = nextQueue;
    setHistory(nextHistory);
    setQueue(nextQueue);
    setWeights((w) => ({ ...w, [last.card.category]: (w[last.card.category] ?? 0) - VERDICT_WEIGHT[last.verdict] }));
    setRecent((r) => r.slice(0, -1));
    setSeen((s) => s - 1);
    if (last.verdict !== "dislike") setLikes((l) => l - 1);
    undoSwipe(groupId, last.card.key)
      .then((res) => {
        if (res.error) setError(res.error);
      })
      .catch(() => setError(t.errors.unknown));
  }, [groupId, t]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "ArrowRight") swipe("like");
      else if (e.key === "ArrowLeft") swipe("dislike");
      else if (e.key === "ArrowUp") swipe("superlike");
      else if (e.key === "Backspace" || (e.key === "z" && (e.ctrlKey || e.metaKey))) undo();
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [swipe, undo]);

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (busy.current || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    if (queueRef.current[0]) setSettled(queueRef.current[0].key);
    setDrag({ x: 0, y: 0, active: true });
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!start.current || start.current.id !== e.pointerId) return;
    setDrag({ x: e.clientX - start.current.x, y: e.clientY - start.current.y, active: true });
  }

  function onPointerEnd(e: PointerEvent<HTMLDivElement>) {
    if (!start.current || start.current.id !== e.pointerId) return;
    start.current = null;
    if (drag.x > SWIPE_X) swipe("like");
    else if (drag.x < -SWIPE_X) swipe("dislike");
    else if (drag.y < -SWIPE_Y) swipe("superlike");
    else setDrag({ x: 0, y: 0, active: false });
  }

  const top = queue[0];
  const behind = queue.slice(1, 3);

  // The tag hangs on its twine: it swings about the eyelet, so the body lags behind the finger.
  const transform = exit
    ? {
        right: "translate(125%, 6%) rotate(30deg)",
        left: "translate(-125%, 6%) rotate(-30deg)",
        up: "translate(0, -135%) rotate(-5deg)",
      }[exit]
    : `translate(${drag.x * 0.55}px, ${Math.min(drag.y, 60) * 0.3}px) rotate(${drag.x * 0.09}deg)`;

  const likeLevel = exit === "right" ? 1 : Math.max(0, Math.min(1, drag.x / (SWIPE_X * 0.65)));
  const nopeLevel = exit === "left" ? 1 : Math.max(0, Math.min(1, -drag.x / (SWIPE_X * 0.65)));
  const superLevel =
    exit === "up" ? 1 : Math.max(0, Math.min(1, -drag.y / (SWIPE_Y * 0.7))) * (Math.abs(drag.x) < SWIPE_X * 0.7 ? 1 : 0);

  return (
    <div className="mat sw-mat">
      {!aiEnabled ? <p className="sw-note-line">{t.gifts.aiOff}</p> : null}
      {error ? (
        <Alert tone="error" className="mt-3">
          {error}
        </Alert>
      ) : null}

      {top ? (
        <div className="sw-deck">
          <span aria-hidden className="twine" />
          {[...behind].reverse().map((card, i) => (
            <div key={card.key} aria-hidden data-k={behind.length - i} className="sw-card">
              <Tag card={card} aiLabel={t.gifts.aiBadge} categoryLabel={t.gifts.categories[card.category]} />
            </div>
          ))}
          <div
            key={top.key}
            role="group"
            aria-roledescription="card"
            aria-label={top.title}
            data-k="0"
            className={clsx("sw-card", settled !== top.key && "sw-settle")}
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
            <Tag card={top} aiLabel={t.gifts.aiBadge} categoryLabel={t.gifts.categories[top.category]} />
            <Mark level={likeLevel} kind="like">
              {t.gifts.like}
            </Mark>
            <Mark level={nopeLevel} kind="nope">
              {t.gifts.dislike}
            </Mark>
            <Mark level={superLevel} kind="sup">
              {t.gifts.superlike}
            </Mark>
          </div>
        </div>
      ) : (
        <div className="sw-empty">
          <span aria-hidden className="tape" style={{ top: -9, left: "calc(50% - 32px)", "--r": "-3deg" } as CSSProperties} />
          <EmptyState icon={<Gift />} title={t.gifts.deckEmpty} text={t.gifts.deckEmptyText} />
          <div className="mt-2 grid gap-2">
            {aiEnabled ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  aiCalls.current = Math.min(aiCalls.current, MAX_AI_CALLS - 1);
                  void fetchAi();
                }}
                disabled={ai.status === "loading"}
              >
                {ai.status === "loading" ? <Loader2 className="size-4 animate-spin" /> : null}
                {t.gifts.moreAi}
              </Button>
            ) : null}
            <LinkButton href={`/groups/${groupId}/swipe/results`} variant="primary">
              {t.gifts.seeResults}
            </LinkButton>
            {likes > 0 ? (
              <LinkButton href={`/groups/${groupId}/swipe/products`} variant="secondary">
                <ShoppingBag className="size-4" aria-hidden />
                {productsExtra[locale].roundCta}
              </LinkButton>
            ) : null}
          </div>
        </div>
      )}

      {top ? (
        <div className="sw-keys">
          <Key label={t.gifts.undo}>
            <button
              type="button"
              onClick={undo}
              disabled={history.length === 0}
              aria-label={t.gifts.undo}
              className="sticker sw-stk sw-stk-un"
              style={{ "--c": "var(--color-card)", "--r": "-4deg" } as CSSProperties}
            >
              <Undo2 />
            </button>
          </Key>
          <Key label={t.gifts.dislike}>
            <button
              type="button"
              onClick={() => swipe("dislike")}
              aria-label={t.gifts.dislike}
              className="sticker sw-stk"
              style={{ "--c": "var(--color-berry-500)", "--r": "-6deg" } as CSSProperties}
            >
              <X />
            </button>
          </Key>
          <Key label={t.gifts.superlike}>
            <button
              type="button"
              onClick={() => swipe("superlike")}
              aria-label={t.gifts.superlike}
              className="sticker sw-stk sw-stk-sup"
              style={{ "--c": "var(--color-tang)", "--r": "5deg" } as CSSProperties}
            >
              <Star />
            </button>
          </Key>
          <Key label={t.gifts.like}>
            <button
              type="button"
              onClick={() => swipe("like")}
              aria-label={t.gifts.like}
              className="sticker sw-stk"
              style={{ "--c": "#1f8a63", "--r": "-3deg" } as CSSProperties}
            >
              <Heart />
            </button>
          </Key>
        </div>
      ) : null}

      <div className="mx-auto mt-4 max-w-[19.5rem] space-y-3">
        <p className="sw-note-line min-h-5 text-center" aria-live="polite">
          {ai.status === "loading" ? (
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="size-4 animate-spin" />
              {t.gifts.aiLoading}
            </span>
          ) : ai.status === "added" ? (
            t.gifts.aiAdded
          ) : top ? (
            <span className="hidden sm:inline">{t.gifts.hint}</span>
          ) : null}
        </p>
        {ai.status === "error" && ai.message ? <Alert tone="warning">{ai.message}</Alert> : null}
      </div>

      {top ? (
        <div className="sw-foot">
          <span className="sr-only">{fmt(t.gifts.stats, { seen, likes })}</span>
          <Sticker color="var(--color-card)" rotate={-6} className="sw-count">
            <span aria-hidden>
              <b>{seen}</b>
              <small>{x.seen}</small>
            </span>
          </Sticker>
          <LinkButton href={`/groups/${groupId}/swipe/results`} variant="secondary" size="sm">
            {t.gifts.seeResults}
          </LinkButton>
          <Sticker color="var(--color-tang)" rotate={5} className="sw-count">
            <span aria-hidden>
              <b>{likes}</b>
              <small>{x.liked}</small>
            </span>
          </Sticker>
        </div>
      ) : null}
    </div>
  );
}

/** A gift tag without a photo: wrapping paper, a category icon on a plate, then the text. */
function Tag({ card, aiLabel, categoryLabel }: { card: GiftCard; aiLabel: string; categoryLabel: string }) {
  return (
    <div className="tag sw-tag">
      <div className="sw-art" style={giftArtStyle(card.key, card.category)}>
        <span className="sw-plate">
          <CategoryIcon category={card.category} />
        </span>
        {card.source === "ai" ? (
          <span className="sw-ai">
            <Badge tone="gold">{aiLabel}</Badge>
          </span>
        ) : null}
      </div>
      <div className="sw-tx">
        <Label9 className="sw-cat">{categoryLabel}</Label9>
        <p className="sw-title">{card.title}</p>
        {card.description ? <p className="sw-desc">{card.description}</p> : null}
        <p className="sw-price">{card.priceLabel ?? `${card.priceMin} – ${card.priceMax}`}</p>
      </div>
    </div>
  );
}

/** The sticker that is pressed onto the tag while you drag it. */
function Mark({ level, kind, children }: { level: number; kind: "like" | "nope" | "sup"; children: string }) {
  return (
    <span aria-hidden className={`sw-mark ${kind}`} style={{ opacity: level }}>
      {children}
    </span>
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
