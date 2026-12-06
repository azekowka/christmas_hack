import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/ui";
import { productsExtra } from "@/i18n/extra/products";
import { getI18n } from "@/i18n/server";
import { rankLikes } from "@/lib/gifts/deck";
import { loadSwipes } from "@/lib/gifts/profile";
import { getGroupContext } from "@/lib/groups";
import { productQueryFor } from "@/lib/products/queries";
import { ProductDeck, type RoundSource } from "./product-deck";

/** Liked cards the round draws from: superlikes first, then the latest likes. */
const MAX_SOURCES = 6;

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getI18n();
  return { title: productsExtra[locale].roundTitle };
}

export default async function ProductRoundPage({ params }: PageProps<"/groups/[id]/swipe/products">) {
  const { id } = await params;
  const { t, locale } = await getI18n();
  const px = productsExtra[locale];
  const { user, supabase } = await getGroupContext(id);
  const [swipes, { data: items }] = await Promise.all([
    loadSwipes(supabase, id, user.id),
    supabase.from("wishlist_items").select("url").eq("group_id", id).eq("user_id", user.id),
  ]);

  const sources: RoundSource[] = [];
  for (const s of rankLikes(swipes)) {
    if (s.verdict === "dislike" || s.category === "experience") continue; // an outing is not a product
    const query = productQueryFor(s.card_key, s.title);
    if (!sources.some((x) => x.query === query)) sources.push({ title: s.title, query, kind: "like" });
    if (sources.length >= MAX_SOURCES) break;
  }

  return (
    <div className="space-y-4">
      <Link
        href={`/groups/${id}/swipe/results`}
        className="inline-flex items-center gap-1 text-sm font-bold text-pine-900 hover:underline"
      >
        <ChevronLeft className="size-4" aria-hidden />
        {t.gifts.resultsTitle}
      </Link>
      <PageTitle subtitle={px.roundSubtitle}>{px.roundTitle}</PageTitle>
      <ProductDeck
        groupId={id}
        mode="wishlist"
        sources={sources}
        takenUrls={(items ?? []).flatMap((i) => (i.url ? [i.url] : []))}
        takenKeys={[]}
      />
    </div>
  );
}
