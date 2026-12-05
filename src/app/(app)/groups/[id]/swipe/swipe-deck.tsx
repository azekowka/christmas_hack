"use client";

import clsx from "clsx";
import { Heart, Loader2, Star, Undo2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Alert, Badge, Button, LinkButton } from "@/components/ui";
import { fmt } from "@/i18n";
import { useT } from "@/i18n/client";
import { mergeAiCards, reorderQueue, VERDICT_WEIGHT } from "@/lib/gifts/deck";
import type { GiftCard, GiftCategory, SwipeVerdict } from "@/lib/gifts/types";
import { recordSwipe, undoSwipe } from "../../gift-actions";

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
  const { t } = useT();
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
  const next = queue[1];

  const transform = exit
    ? {
        right: "translate(140%, -4%) rotate(18deg)",
        left: "translate(-140%, -4%) rotate(-18deg)",
        up: "translate(0, -130%) rotate(0deg)",
      }[exit]
    : `translate(${drag.x}px, ${Math.min(drag.y, 60)}px) rotate(${drag.x / 18}deg)`;

  const likeLevel = exit === "right" ? 1 : Math.max(0, Math.min(1, drag.x / SWIPE_X));
  const nopeLevel = exit === "left" ? 1 : Math.max(0, Math.min(1, -drag.x / SWIPE_X));
  const superLevel = exit === "up" ? 1 : Math.max(0, Math.min(1, -drag.y / SWIPE_Y)) * (Math.abs(drag.x) < SWIPE_X ? 1 : 0);

  return (
    <div className="space-y-4">
      {!aiEnabled ? <p className="text-sm text-muted">{t.gifts.aiOff}</p> : null}
      {error ? <Alert tone="error">{error}</Alert> : null}

      {top ? (
        <div className="relative mx-auto h-[22rem] w-full max-w-sm select-none sm:h-[25.5rem]">
          {next ? (
            <div aria-hidden className="absolute inset-0 translate-y-3 scale-[0.95] opacity-70">
              <CardFace card={next} aiLabel={t.gifts.aiBadge} categoryLabel={t.gifts.categories[next.category]} />
            </div>
          ) : null}
          <div
            key={top.key}
            role="group"
            aria-roledescription="card"
            aria-label={top.title}
            className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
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
            <CardFace card={top} aiLabel={t.gifts.aiBadge} categoryLabel={t.gifts.categories[top.category]} />
            <Stamp level={likeLevel} className="top-6 left-5 -rotate-12 text-pine-700 ring-pine-600">
              {t.gifts.like}
            </Stamp>
            <Stamp level={nopeLevel} className="top-6 right-5 rotate-12 text-berry-600 ring-berry-500">
              {t.gifts.dislike}
            </Stamp>
            <Stamp level={superLevel} className="bottom-28 left-1/2 -translate-x-1/2 text-gold-500 ring-gold-400">
              {t.gifts.superlike}
            </Stamp>
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-sm rounded-2xl bg-snow p-6 text-center shadow-(--shadow-card) ring-1 ring-pine-900/5">
          <p className="text-4xl" aria-hidden>
            🎄
          </p>
          <p className="mt-2 text-lg font-extrabold text-pine-900">{t.gifts.deckEmpty}</p>
          <p className="mt-1 text-sm text-muted">{t.gifts.deckEmptyText}</p>
          <div className="mt-4 grid gap-2">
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
          </div>
        </div>
      )}

      {top ? (
        <div className="mx-auto flex max-w-sm items-start justify-center gap-4">
          <RoundButton label={t.gifts.undo} onClick={undo} disabled={history.length === 0} size="sm">
            <Undo2 className="size-5" />
          </RoundButton>
          <RoundButton label={t.gifts.dislike} onClick={() => swipe("dislike")} tone="berry">
            <X className="size-7" strokeWidth={2.5} />
          </RoundButton>
          <RoundButton label={t.gifts.superlike} onClick={() => swipe("superlike")} tone="gold">
            <Star className="size-6" strokeWidth={2.5} />
          </RoundButton>
          <RoundButton label={t.gifts.like} onClick={() => swipe("like")} tone="pine">
            <Heart className="size-7" strokeWidth={2.5} />
          </RoundButton>
        </div>
      ) : null}

      <div className="mx-auto max-w-sm space-y-3">
        <p className="min-h-5 text-center text-sm text-muted" aria-live="polite">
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
        {top ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-white/70 px-4 py-3 ring-1 ring-pine-900/5">
            <span className="text-sm tabular-nums text-pine-800">
              {fmt(t.gifts.stats, { seen, likes })}
            </span>
            <LinkButton href={`/groups/${groupId}/swipe/results`} variant="secondary" size="sm">
              {t.gifts.seeResults}
            </LinkButton>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function CardFace({
  card,
  aiLabel,
  categoryLabel,
}: {
  card: GiftCard;
  aiLabel: string;
  categoryLabel: string;
}) {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-3xl bg-snow shadow-(--shadow-card) ring-1 ring-pine-900/10">
      <div className="relative flex flex-1 items-center justify-center bg-frost">
        <span className="text-[5.5rem] leading-none drop-shadow-sm sm:text-[6.5rem]" aria-hidden>
          {card.emoji || "🎁"}
        </span>
        <div className="absolute top-3 left-3 flex gap-1.5">
          <Badge tone="gray">{categoryLabel}</Badge>
          {card.source === "ai" ? <Badge tone="gold">{aiLabel}</Badge> : null}
        </div>
      </div>
      <div className="space-y-1.5 p-5">
        <p className="text-xl leading-tight font-extrabold text-pine-900">{card.title}</p>
        {card.description ? <p className="text-sm leading-snug text-muted">{card.description}</p> : null}
        <p className="pt-1 text-base font-bold tabular-nums text-pine-800">
          {card.priceLabel ?? `${card.priceMin} – ${card.priceMax}`}
        </p>
      </div>
    </div>
  );
}

function Stamp({ level, className, children }: { level: number; className: string; children: string }) {
  return (
    <span
      aria-hidden
      className={clsx(
        "pointer-events-none absolute rounded-lg bg-snow/90 px-3 py-1 text-lg font-extrabold tracking-wide uppercase ring-4",
        className,
      )}
      style={{ opacity: level }}
    >
      {children}
    </span>
  );
}

function RoundButton({
  label,
  onClick,
  disabled,
  tone = "gray",
  size = "lg",
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: "gray" | "berry" | "gold" | "pine";
  size?: "sm" | "lg";
  children: ReactNode;
}) {
  return (
    <div className="flex w-16 flex-col items-center gap-1">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        className={clsx(
          "pressable inline-flex items-center justify-center rounded-full bg-white shadow-sm ring-1 disabled:opacity-40",
          size === "lg" ? "size-16" : "mt-2 size-12",
          {
            gray: "text-pine-700 ring-pine-900/10 hover:bg-pine-50",
            berry: "text-berry-600 ring-berry-500/30 hover:bg-berry-50",
            gold: "text-gold-500 ring-gold-400/50 hover:bg-gold-100",
            pine: "text-pine-700 ring-pine-600/30 hover:bg-pine-50",
          }[tone],
        )}
      >
        {children}
      </button>
      <span className="text-center text-xs leading-tight font-semibold text-pine-800">{label}</span>
    </div>
  );
}
