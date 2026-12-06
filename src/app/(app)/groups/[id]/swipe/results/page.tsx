import { ChartBar, ChevronLeft, Gift, Layers, Lock, PenLine, ShoppingBag, Star, Trash2, X } from "lucide-react";
import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/action-form";
import { Badge, Card, CardTitle, EmptyState, Label9, LinkButton, PageTitle, ProgressBar } from "@/components/ui";
import { ProductStrip } from "@/components/product-strip";
import { giftsExtra } from "@/i18n/extra/gifts";
import { productsExtra } from "@/i18n/extra/products";
import { getI18n, getT } from "@/i18n/server";
import { isAiEnabled } from "@/lib/ai/claude";
import { formatMoney } from "@/lib/format";
import { getGroupContext } from "@/lib/groups";
import { categoryWeights, isGiftCategory, rankLikes } from "@/lib/gifts/deck";
import { loadSwipes } from "@/lib/gifts/profile";
import { productQueryFor } from "@/lib/products/queries";
import type { GiftCategory } from "@/lib/gifts/types";
import { addSwipeToWishlist, resetSwipes, undoSwipe } from "../../../gift-actions";
import { GiftSwatch } from "../gift-art";
import { SummaryForm } from "./summary-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).gifts.resultsTitle };
}

export default async function SwipeResultsPage({ params }: PageProps<"/groups/[id]/swipe/results">) {
  const { id } = await params;
  const { t, locale } = await getI18n();
  const x = giftsExtra[locale];
  const px = productsExtra[locale];
  const { group, user, supabase } = await getGroupContext(id);
  const [swipes, { data: items }, { data: info }] = await Promise.all([
    loadSwipes(supabase, id, user.id),
    supabase.from("wishlist_items").select("title").eq("group_id", id).eq("user_id", user.id),
    supabase.from("wishlists").select("swipe_summary").eq("group_id", id).eq("user_id", user.id).maybeSingle(),
  ]);

  const liked = rankLikes(swipes);
  // outings (cinema, a workshop) are not something to buy on a marketplace
  const productLikes = liked.filter((s) => s.category !== "experience");
  const disliked = swipes.filter((s) => s.verdict === "dislike").reverse();
  const weights = categoryWeights(swipes);
  const categories = (Object.entries(weights) as [GiftCategory, number][])
    .filter(([c, w]) => w > 0 && isGiftCategory(c))
    .sort((a, b) => b[1] - a[1]);
  const maxWeight = categories[0]?.[1] ?? 1;
  const inWishlist = new Set((items ?? []).map((i) => i.title.trim().toLowerCase()));
  const money = (n: number) => formatMoney(n, group.currency, locale);

  return (
    <div className="space-y-5">
      <Link href={`/groups/${id}/swipe`} className="inline-flex items-center gap-1 text-sm font-bold text-pine-900 hover:underline">
        <ChevronLeft className="size-4" aria-hidden />
        {t.gifts.backToDeck}
      </Link>
      <PageTitle
        subtitle={
          <span className="inline-flex items-start gap-2">
            <Lock className="mt-1 size-4 shrink-0" aria-hidden />
            {t.gifts.resultsSubtitle}
          </span>
        }
      >
        {t.gifts.resultsTitle}
      </PageTitle>

      {swipes.length === 0 ? (
        <Card className="lay">
          <EmptyState icon={<Gift />} title={t.gifts.likedEmpty}>
            <LinkButton href={`/groups/${id}/swipe`} variant="primary">
              {t.gifts.entryCta}
            </LinkButton>
          </EmptyState>
        </Card>
      ) : (
        <>
          <section className="sw-note lay">
            <span aria-hidden className="tape" style={{ top: -9, left: "calc(50% - 32px)", "--r": "-3deg" } as CSSProperties} />
            <h2 className="mb-1 flex items-center gap-2 font-display text-xl leading-tight font-black text-pine-950">
              <PenLine className="size-5 text-berry-500" aria-hidden />
              {t.gifts.summaryTitle}
            </h2>
            <p className="mb-3 text-sm text-pine-800">{t.gifts.summaryText}</p>
            <SummaryForm
              groupId={id}
              defaultValue={info?.swipe_summary ?? ""}
              aiEnabled={isAiEnabled()}
              canDraft={liked.length >= 3}
            />
          </section>

          {categories.length > 0 ? (
            <Card className="lay [--d:80ms]">
              <CardTitle icon={<ChartBar />}>{t.gifts.categoriesTitle}</CardTitle>
              <div className="space-y-3">
                {categories.map(([category, weight]) => (
                  <ProgressBar
                    key={category}
                    label={t.gifts.categories[category]}
                    value={weight}
                    max={maxWeight}
                    display={`+${weight}`}
                  />
                ))}
              </div>
            </Card>
          ) : null}

          <div className="paper-shadow sw-receipt lay [--d:160ms]">
            <div className="zigb bg-paper pb-1.5">
              <div className="sw-receipt-in">
                <div className="sw-receipt-head">
                  <Label9>
                    {t.brand} · {group.name}
                  </Label9>
                  <h2 className="mt-1.5">{t.gifts.likedTitle}</h2>
                </div>

                {liked.length === 0 ? (
                  <p className="py-4 text-sm text-muted">{t.gifts.likedEmpty}</p>
                ) : (
                  <ul>
                    {liked.map((s) => {
                      const added = inWishlist.has(s.title.trim().toLowerCase());
                      return (
                        <li key={s.card_key} className="sw-line">
                          <GiftSwatch seed={s.card_key} category={s.category} size={46} />
                          <div className="sw-line-main">
                            <p className="sw-line-title">
                              {s.verdict === "superlike" ? (
                                <span className="sw-star" role="img" aria-label={t.gifts.superlike}>
                                  <Star aria-hidden />
                                </span>
                              ) : null}
                              {s.title}
                            </p>
                            <p className="sw-line-price">
                              {money(s.price_min)} – {money(s.price_max)}
                            </p>
                          </div>
                          <div className="sw-line-acts">
                            {added ? (
                              <Badge tone="pine">{t.gifts.inWishlist}</Badge>
                            ) : (
                              <ActionButton
                                action={addSwipeToWishlist.bind(null, id, s.card_key)}
                                variant="secondary"
                                size="sm"
                              >
                                {t.gifts.addToWishlist}
                              </ActionButton>
                            )}
                            <ActionButton
                              action={undoSwipe.bind(null, id, s.card_key)}
                              variant="ghost"
                              size="sm"
                              className="!px-2"
                            >
                              <Trash2 className="size-4" aria-hidden />
                              <span className="sr-only">{t.gifts.remove}</span>
                            </ActionButton>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <p className="sw-receipt-total">
                  <span>{x.receiptTotal}</span>
                  <span className="tabular-nums">{liked.length}</span>
                </p>

                {disliked.length > 0 ? (
                  <div className="mt-5 border-t-2 border-dashed border-pine-950/35 pt-4">
                    <Label9 className="mb-2.5 block">{t.gifts.dislikedTitle}</Label9>
                    <ul className="sw-nope">
                      {disliked.map((s) => (
                        <li key={s.card_key}>
                          <X aria-hidden />
                          {s.title}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {productLikes.length > 0 ? (
            <Card className="lay [--d:200ms]">
              <CardTitle icon={<ShoppingBag />}>{px.likesTitle}</CardTitle>
              <p className="mb-3 text-sm text-muted">{px.roundCtaText}</p>
              <LinkButton href={`/groups/${id}/swipe/products`} variant="primary" className="mb-4 w-full">
                <Layers className="size-4" aria-hidden />
                {px.roundCta}
              </LinkButton>
              <p className="mb-1 text-sm text-muted">{px.likesText}</p>
              {productLikes.slice(0, 6).map((s) => (
                <ProductStrip
                  key={s.card_key}
                  groupId={id}
                  query={productQueryFor(s.card_key, s.title)}
                  mode="wishlist"
                  heading={
                    <span className="flex items-center gap-2.5">
                      <GiftSwatch seed={s.card_key} category={s.category} size={34} />
                      <span className="min-w-0">
                        <span className="block truncate font-display font-black text-pine-950">{s.title}</span>
                        <span className="block font-mono text-xs text-muted">
                          {money(s.price_min)} – {money(s.price_max)}
                        </span>
                      </span>
                    </span>
                  }
                />
              ))}
            </Card>
          ) : null}

          <div className="grid gap-3 pt-1 sm:grid-cols-2">
            <LinkButton href={`/groups/${id}/swipe`} variant="primary">
              {t.gifts.backToDeck}
            </LinkButton>
            <ActionButton
              action={resetSwipes.bind(null, id)}
              variant="danger"
              className="w-full"
              confirm={t.gifts.resetConfirm}
            >
              {t.gifts.resetAll}
            </ActionButton>
          </div>
        </>
      )}
    </div>
  );
}
