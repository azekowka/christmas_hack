"use client";

import { ExternalLink, Gift, ShoppingBag, Sparkles } from "lucide-react";
import { useState, useTransition } from "react";
import { Alert, Button } from "@/components/ui";
import { useT } from "@/i18n/client";
import type { GiftPick } from "@/lib/ai/gift-picks";
import { formatMoney } from "@/lib/format";
import { suggestGifts } from "../../actions";
import { Notebook } from "./notebook";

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
    <Notebook title={t.picks.title} icon={<ShoppingBag />}>
      <p className="mt-2 mb-3 text-sm text-pine-800">{t.picks.text}</p>
      {picks ? (
        <ul className="mb-3">
          {picks.map((p) => (
            <li key={p.url} className="rc-idea flex gap-3">
              {p.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- marketplace CDN, checked server-side
                <img src={p.imageUrl} alt="" referrerPolicy="no-referrer" loading="lazy" className="rc-ph" />
              ) : (
                <span aria-hidden className="rc-ph grid place-items-center">
                  <Gift className="size-6 text-pine-700" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="font-display font-black break-words">{p.title}</p>
                {p.price && p.currency ? (
                  <p className="rc-price text-berry-600">≈ {formatMoney(p.price, p.currency, locale)}</p>
                ) : null}
                <p className="rc-why">{p.why}</p>
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="rc-link mt-1">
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
    </Notebook>
  );
}
