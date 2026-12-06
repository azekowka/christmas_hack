import { ExternalLink, Layers, Lightbulb, Star, Heart } from "lucide-react";
import { ProductStrip } from "@/components/product-strip";
import { Alert, Badge, LinkButton, Sticker } from "@/components/ui";
import { fmt, type Locale } from "@/i18n";
import { productsExtra } from "@/i18n/extra/products";
import type { Dictionary } from "@/i18n/ru";
import type { GiftIdea } from "@/lib/ai/gifts";
import { formatMoney } from "@/lib/format";
import { categoryWeights, marketplaceSearchUrl, rankLikes, topCategories } from "@/lib/gifts/deck";
import type { SwipeRow } from "@/lib/gifts/profile";
import { GiftSwatch } from "../swipe/gift-art";
import { IdeasButton } from "./ideas-button";
import { Notebook } from "./notebook";

type Common = { t: Dictionary; locale: Locale; currency: string };

/** What the recipient told us through the gift swipe: their note, weighted likes and dislikes. */
export function RecipientTaste({
  t,
  locale,
  currency,
  swipes,
  note,
  roundHref,
}: Common & { swipes: SwipeRow[]; note: string | null; /** the Santa's product round, when there is something to draw from */ roundHref?: string }) {
  const px = productsExtra[locale];
  const liked = rankLikes(swipes).slice(0, 8);
  const disliked = swipes.filter((s) => s.verdict === "dislike").slice(-8).reverse();
  const top = topCategories(categoryWeights(swipes));
  const money = (n: number) => formatMoney(n, currency, locale);

  return (
    <Notebook title={t.gifts.tasteTitle} icon={<Heart />}>
      {note ? (
        <div className="mt-3 rounded-[3px] bg-gold-100 px-4 py-3 shadow-[0_2px_4px_rgb(60_35_10/0.25)]">
          <p className="label9">{t.gifts.tasteNote}</p>
          <p className="rc-hand mt-1">“{note}”</p>
        </div>
      ) : null}
      {swipes.length === 0 ? (
        <p className="mt-3 text-sm text-pine-800">{t.gifts.tasteEmpty}</p>
      ) : (
        <div className="mt-3 space-y-4">
          <p className="text-sm text-pine-800">{t.gifts.tasteText}</p>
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
            <ul>
              {liked.map((s) => (
                <li key={s.card_key} className="flex items-center gap-3 border-b border-dotted border-pine-950/30 py-2.5 last:border-0">
                  <GiftSwatch seed={s.card_key} category={s.category} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 font-display font-black text-pine-950">
                      {s.verdict === "superlike" ? (
                        <Star className="size-4 shrink-0 fill-gold-400 text-gold-500" aria-label={t.gifts.superlike} />
                      ) : null}
                      <span className="truncate">{s.title}</span>
                    </p>
                    <p className="rc-price text-muted">
                      {money(s.price_min)} – {money(s.price_max)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
          {roundHref && liked.some((s) => s.category !== "experience") ? (
            <div>
              <p className="mb-2 text-sm text-pine-800">{px.santaRoundCtaText}</p>
              <LinkButton href={roundHref} variant="primary" className="w-full">
                <Layers className="size-4" aria-hidden />
                {px.santaRoundCta}
              </LinkButton>
            </div>
          ) : null}
          {disliked.length > 0 ? (
            <div>
              <p className="label9 mb-1.5">{t.gifts.avoidTitle}</p>
              <ul className="rc-chips no">
                {disliked.map((s) => (
                  <li key={s.card_key}>{s.title}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </Notebook>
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
  savedKeys = [],
}: Common & { groupId: string; ideas: GiftIdea[]; aiEnabled: boolean; thinProfile: boolean; savedKeys?: string[] }) {
  const money = (n: number) => formatMoney(n, currency, locale);
  const px = productsExtra[locale];
  return (
    <Notebook title={t.gifts.helperTitle} icon={<Lightbulb />}>
      <p className="mt-2 mb-3 text-sm text-pine-800">{t.gifts.helperText}</p>
      {!aiEnabled ? (
        <Alert tone="info">{t.gifts.aiErrors.ai_disabled}</Alert>
      ) : (
        <>
          {thinProfile && ideas.length === 0 ? <p className="mb-3 text-sm text-pine-800">{t.gifts.helperThin}</p> : null}
          {ideas.length > 0 ? (
            <ol className="mb-5">
              {ideas.map((idea, i) => (
                <li key={`${i}-${idea.title}`} className="rc-idea">
                  <div className="flex items-start justify-between gap-3">
                    <h3>{idea.title}</h3>
                    <Sticker
                      color={idea.match >= 75 ? "var(--color-fir)" : "var(--color-kraft-dark)"}
                      rotate={6}
                      className="size-12 shrink-0 text-[11px] tabular-nums"
                    >
                      <span aria-label={fmt(t.gifts.ideaMatch, { match: idea.match })}>{idea.match}%</span>
                    </Sticker>
                  </div>
                  <p className="rc-why">{idea.why}</p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="rc-price">
                      {money(idea.priceMin)} – {money(idea.priceMax)}
                      <span className="ml-2 font-sans text-xs font-normal text-muted">{t.gifts.basedOn[idea.basedOn]}</span>
                    </span>
                    <a
                      href={marketplaceSearchUrl(idea.searchQuery || idea.title, currency)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rc-link"
                    >
                      {t.gifts.ideaSearch}
                      <ExternalLink className="size-3.5" />
                    </a>
                  </div>
                  <ProductStrip
                    groupId={groupId}
                    query={idea.searchQuery || idea.title}
                    budget={idea.priceMax}
                    mode="santa"
                    savedKeys={savedKeys}
                    heading={<span className="font-mono text-xs font-bold tracking-wider text-pine-800 uppercase">{px.ideaProducts}</span>}
                  />
                </li>
              ))}
            </ol>
          ) : null}
          {ideas.length > 0 ? (
            <LinkButton href={`/groups/${groupId}/recipient/products`} variant="secondary" className="mb-3 w-full">
              <Layers className="size-4" aria-hidden />
              {px.santaRoundCta}
            </LinkButton>
          ) : null}
          <IdeasButton groupId={groupId} hasIdeas={ideas.length > 0} />
        </>
      )}
    </Notebook>
  );
}
