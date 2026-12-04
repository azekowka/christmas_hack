import { Star, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/action-form";
import { Badge, Card, CardTitle, EmptyState, LinkButton, PageTitle, ProgressBar } from "@/components/ui";
import { getI18n, getT } from "@/i18n/server";
import { isAiEnabled } from "@/lib/ai/claude";
import { formatMoney } from "@/lib/format";
import { getGroupContext } from "@/lib/groups";
import { categoryWeights, isGiftCategory, rankLikes } from "@/lib/gifts/deck";
import { loadSwipes } from "@/lib/gifts/profile";
import type { GiftCategory } from "@/lib/gifts/types";
import { addSwipeToWishlist, resetSwipes, undoSwipe } from "../../../gift-actions";
import { SummaryForm } from "./summary-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).gifts.resultsTitle };
}

export default async function SwipeResultsPage({ params }: PageProps<"/groups/[id]/swipe/results">) {
  const { id } = await params;
  const { t, locale } = await getI18n();
  const { group, user, supabase } = await getGroupContext(id);
  const [swipes, { data: items }, { data: info }] = await Promise.all([
    loadSwipes(supabase, id, user.id),
    supabase.from("wishlist_items").select("title").eq("group_id", id).eq("user_id", user.id),
    supabase.from("wishlists").select("swipe_summary").eq("group_id", id).eq("user_id", user.id).maybeSingle(),
  ]);

  const liked = rankLikes(swipes);
  const disliked = swipes.filter((s) => s.verdict === "dislike").reverse();
  const weights = categoryWeights(swipes);
  const categories = (Object.entries(weights) as [GiftCategory, number][])
    .filter(([c, w]) => w > 0 && isGiftCategory(c))
    .sort((a, b) => b[1] - a[1]);
  const maxWeight = categories[0]?.[1] ?? 1;
  const inWishlist = new Set((items ?? []).map((i) => i.title.trim().toLowerCase()));
  const money = (n: number) => formatMoney(n, group.currency, locale);

  return (
    <div className="space-y-4">
      <Link href={`/groups/${id}/swipe`} className="inline-block text-sm font-semibold text-pine-700 hover:text-pine-900">
        ← {t.gifts.backToDeck}
      </Link>
      <PageTitle subtitle={`🔒 ${t.gifts.resultsSubtitle}`}>{t.gifts.resultsTitle}</PageTitle>

      {swipes.length === 0 ? (
        <Card>
          <EmptyState icon="🎁" title={t.gifts.likedEmpty}>
            <LinkButton href={`/groups/${id}/swipe`} variant="primary">
              {t.gifts.entryCta}
            </LinkButton>
          </EmptyState>
        </Card>
      ) : (
        <>
          <Card>
            <CardTitle icon="✍️">{t.gifts.summaryTitle}</CardTitle>
            <p className="mb-3 text-sm text-muted">{t.gifts.summaryText}</p>
            <SummaryForm
              groupId={id}
              defaultValue={info?.swipe_summary ?? ""}
              aiEnabled={isAiEnabled()}
              canDraft={liked.length >= 3}
            />
          </Card>

          {categories.length > 0 ? (
            <Card>
              <CardTitle icon="📊">{t.gifts.categoriesTitle}</CardTitle>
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

          <Card>
            <CardTitle icon="💚" action={<Badge tone="gray">{liked.length}</Badge>}>
              {t.gifts.likedTitle}
            </CardTitle>
            {liked.length === 0 ? (
              <p className="text-sm text-muted">{t.gifts.likedEmpty}</p>
            ) : (
              <ul className="divide-y divide-pine-900/5">
                {liked.map((s) => {
                  const added = inWishlist.has(s.title.trim().toLowerCase());
                  return (
                    <li key={s.card_key} className="flex items-center gap-3 py-3">
                      <span className="text-3xl" aria-hidden>
                        {s.emoji ?? "🎁"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 font-bold text-pine-900">
                          {s.verdict === "superlike" ? (
                            <Star className="size-4 shrink-0 fill-gold-400 text-gold-500" aria-label={t.gifts.superlike} />
                          ) : null}
                          <span className="truncate">{s.title}</span>
                        </p>
                        <p className="text-sm tabular-nums text-muted">
                          {money(s.price_min)} – {money(s.price_max)}
                        </p>
                      </div>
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
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {disliked.length > 0 ? (
            <Card>
              <CardTitle icon="🙅">{t.gifts.dislikedTitle}</CardTitle>
              <ul className="flex flex-wrap gap-2">
                {disliked.map((s) => (
                  <li key={s.card_key} className="rounded-full bg-pine-50 px-3 py-1 text-sm text-pine-800">
                    {s.emoji ? <span aria-hidden>{s.emoji} </span> : null}
                    {s.title}
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          <div className="grid gap-2 sm:grid-cols-2">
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
