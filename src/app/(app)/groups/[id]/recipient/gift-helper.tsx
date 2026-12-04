import { ExternalLink, Star } from "lucide-react";
import { Alert, Badge, Card, CardTitle } from "@/components/ui";
import { fmt, type Locale } from "@/i18n";
import type { Dictionary } from "@/i18n/ru";
import type { GiftIdea } from "@/lib/ai/gifts";
import { formatMoney } from "@/lib/format";
import { categoryWeights, marketplaceSearchUrl, rankLikes, topCategories } from "@/lib/gifts/deck";
import type { SwipeRow } from "@/lib/gifts/profile";
import { IdeasButton } from "./ideas-button";

type Common = { t: Dictionary; locale: Locale; currency: string };

/** What the recipient told us through the gift swipe: their note, weighted likes and dislikes. */
export function RecipientTaste({ t, locale, currency, swipes, note }: Common & { swipes: SwipeRow[]; note: string | null }) {
  const liked = rankLikes(swipes).slice(0, 8);
  const disliked = swipes.filter((s) => s.verdict === "dislike").slice(-8).reverse();
  const top = topCategories(categoryWeights(swipes));
  const money = (n: number) => formatMoney(n, currency, locale);

  return (
    <Card>
      <CardTitle icon="💘">{t.gifts.tasteTitle}</CardTitle>
      {note ? (
        <div className="mb-4 rounded-2xl bg-gold-100/60 px-4 py-3">
          <p className="text-sm font-bold">{t.gifts.tasteNote}</p>
          <p className="mt-1 whitespace-pre-line text-pine-900">“{note}”</p>
        </div>
      ) : null}
      {swipes.length === 0 ? (
        <p className="text-sm text-muted">{t.gifts.tasteEmpty}</p>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted">{t.gifts.tasteText}</p>
          {top.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {top.map((c) => (
                <Badge key={c} tone="pine">
                  {t.gifts.categories[c]}
                </Badge>
              ))}
            </div>
          ) : null}
          {liked.length > 0 ? (
            <ul className="divide-y divide-pine-900/5">
              {liked.map((s) => (
                <li key={s.card_key} className="flex items-center gap-3 py-2.5">
                  <span className="text-2xl" aria-hidden>
                    {s.emoji ?? "🎁"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 font-semibold text-pine-900">
                      {s.verdict === "superlike" ? (
                        <Star className="size-4 shrink-0 fill-gold-400 text-gold-500" aria-label={t.gifts.superlike} />
                      ) : null}
                      <span className="truncate">{s.title}</span>
                    </p>
                    <p className="text-xs tabular-nums text-muted">
                      {money(s.price_min)} – {money(s.price_max)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
          {disliked.length > 0 ? (
            <div>
              <p className="mb-1.5 text-sm font-bold">{t.gifts.avoidTitle}</p>
              <ul className="flex flex-wrap gap-1.5">
                {disliked.map((s) => (
                  <li key={s.card_key} className="rounded-full bg-berry-50 px-3 py-1 text-sm text-berry-700">
                    {s.title}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </Card>
  );
}

/** AI gift ideas for the Santa, with the button that (re)generates them. */
export function GiftIdeas({
  t,
  locale,
  currency,
  groupId,
  ideas,
  aiEnabled,
  thinProfile,
}: Common & { groupId: string; ideas: GiftIdea[]; aiEnabled: boolean; thinProfile: boolean }) {
  const money = (n: number) => formatMoney(n, currency, locale);
  return (
    <Card>
      <CardTitle icon="🎯">{t.gifts.helperTitle}</CardTitle>
      <p className="mb-3 text-sm text-muted">{t.gifts.helperText}</p>
      {!aiEnabled ? (
        <Alert tone="info">{t.gifts.aiErrors.ai_disabled}</Alert>
      ) : (
        <>
          {thinProfile && ideas.length === 0 ? <p className="mb-3 text-sm text-muted">{t.gifts.helperThin}</p> : null}
          {ideas.length > 0 ? (
            <ol className="mb-4 space-y-3">
              {ideas.map((idea, i) => (
                <li key={`${i}-${idea.title}`} className="rounded-2xl bg-pine-50/70 px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-bold text-pine-900">{idea.title}</p>
                    <Badge tone={idea.match >= 75 ? "pine" : "gray"} className="shrink-0 tabular-nums">
                      {fmt(t.gifts.ideaMatch, { match: idea.match })}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-pine-800">{idea.why}</p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="font-semibold tabular-nums">
                      {money(idea.priceMin)} – {money(idea.priceMax)}
                      <span className="ml-2 font-normal text-muted">{t.gifts.basedOn[idea.basedOn]}</span>
                    </span>
                    <a
                      href={marketplaceSearchUrl(idea.searchQuery || idea.title, currency)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-pine-700 hover:text-pine-900"
                    >
                      {t.gifts.ideaSearch}
                      <ExternalLink className="size-3.5" />
                    </a>
                  </div>
                </li>
              ))}
            </ol>
          ) : null}
          <IdeasButton groupId={groupId} hasIdeas={ideas.length > 0} />
        </>
      )}
    </Card>
  );
}
