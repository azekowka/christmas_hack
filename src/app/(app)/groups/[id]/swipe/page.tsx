import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/ui";
import { fmt } from "@/i18n";
import { getI18n, getT } from "@/i18n/server";
import { isAiEnabled } from "@/lib/ai/claude";
import { formatMoney, formatPriceRange } from "@/lib/format";
import { getGroupContext } from "@/lib/groups";
import { GIFT_BANK } from "@/lib/gifts/bank";
import { buildBankDeck, categoryWeights } from "@/lib/gifts/deck";
import { loadSwipes } from "@/lib/gifts/profile";
import { SwipeDeck } from "./swipe-deck";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).gifts.swipeTitle };
}

export default async function SwipePage({ params }: PageProps<"/groups/[id]/swipe">) {
  const { id } = await params;
  const { t, locale } = await getI18n();
  const { group, user, supabase } = await getGroupContext(id);
  const swipes = await loadSwipes(supabase, id, user.id);

  const deck = buildBankDeck(GIFT_BANK, {
    locale,
    currency: group.currency,
    budget: group.budget,
    seed: `${user.id}:${id}`,
    exclude: new Set(swipes.map((s) => s.card_key)),
  }).map((card) => ({ ...card, priceLabel: formatPriceRange(card.priceMin, card.priceMax, group.currency, locale) }));

  return (
    <div className="space-y-4">
      <Link href={`/groups/${id}`} className="inline-flex items-center gap-1 text-sm font-bold text-pine-900 hover:underline">
        <ChevronLeft className="size-4" aria-hidden />
        {group.name}
      </Link>
      <PageTitle subtitle={fmt(t.gifts.swipeSubtitle, { budget: formatMoney(group.budget, group.currency, locale) })}>
        {t.gifts.swipeTitle}
      </PageTitle>
      <SwipeDeck
        groupId={id}
        initialDeck={deck}
        initialWeights={categoryWeights(swipes)}
        initialRecent={swipes.slice(-2).map((s) => s.category)}
        initialSeen={swipes.length}
        initialLikes={swipes.filter((s) => s.verdict !== "dislike").length}
        aiEnabled={isAiEnabled()}
      />
    </div>
  );
}
