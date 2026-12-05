"use client";

import { ExternalLink, Sparkles } from "lucide-react";
import { useState, useTransition } from "react";
import { Alert, Button, Card, CardTitle } from "@/components/ui";
import { useT } from "@/i18n/client";
import type { GiftPick } from "@/lib/ai/gift-picks";
import { formatMoney } from "@/lib/format";
import { suggestGifts } from "../../actions";

export function GiftPicks({ groupId }: { groupId: string }) {
  const { t, locale } = useT();
  const [picks, setPicks] = useState<GiftPick[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, start] = useTransition();

  function run() {
    setError(null);
    start(async () => {
      const res = await suggestGifts(groupId);
      if (res.picks) setPicks(res.picks);
      else setError(res.error ?? t.picks.failed);
    });
  }

  return (
    <Card>
      <CardTitle icon="🛍️">{t.picks.title}</CardTitle>
      <p className="mb-3 text-sm text-muted">{t.picks.text}</p>
      {picks ? (
        <ul className="mb-3 space-y-2">
          {picks.map((p) => (
            <li key={p.url} className="flex gap-3 rounded-2xl border border-pine-100 bg-white p-3">
              {p.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- marketplace CDN, checked server-side
                <img src={p.imageUrl} alt="" referrerPolicy="no-referrer" loading="lazy" className="size-16 shrink-0 rounded-xl object-cover" />
              ) : (
                <span aria-hidden className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-pine-50 text-2xl">🎁</span>
              )}
              <div className="min-w-0 flex-1">
                <p className="font-bold break-words">{p.title}</p>
                {p.price && p.currency ? (
                  <p className="text-sm font-semibold text-berry-600">≈ {formatMoney(p.price, p.currency, locale)}</p>
                ) : null}
                <p className="text-sm text-muted">{p.why}</p>
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-pine-700 hover:underline">
                  <ExternalLink className="size-3.5" />
                  {t.picks.open} · {p.shop === "wb" ? "Wildberries" : "Kaspi"}
                </a>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {picks ? <p className="mb-3 text-xs text-muted">{t.picks.hint}</p> : null}
      {error ? <Alert tone="warning" className="mb-3">{error}</Alert> : null}
      <Button type="button" variant="secondary" className={`w-full ${loading ? "animate-pulse" : ""}`} onClick={run} disabled={loading}>
        <Sparkles className="size-4" />
        {loading ? t.picks.loading : picks ? t.picks.again : t.picks.button}
      </Button>
    </Card>
  );
}
