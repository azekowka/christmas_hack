import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/ui";
import { productsExtra } from "@/i18n/extra/products";
import { getI18n } from "@/i18n/server";
import { GiftIdeaListSchema } from "@/lib/ai/gifts";
import { rankLikes } from "@/lib/gifts/deck";
import { loadSwipes } from "@/lib/gifts/profile";
import { getGroupContext, getMyExchange } from "@/lib/groups";
import { productQueryFor } from "@/lib/products/queries";
import { ProductDeck, type RoundSource } from "../../swipe/products/product-deck";

/** Ideas and liked cards the Santa's round draws from. */
const MAX_IDEAS = 3;
const MAX_SOURCES = 8;

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getI18n();
  return { title: productsExtra[locale].santaRoundTitle };
}

/**
 * The Santa's product round: real products for what the recipient liked and
 * for Claude's latest ideas about them. Right sets a product aside
 * (santa_product_saves), which only this Santa ever sees.
 */
export default async function SantaRoundPage({ params }: PageProps<"/groups/[id]/recipient/products">) {
  const { id } = await params;
  const { locale } = await getI18n();
  const px = productsExtra[locale];
  const { memberById, supabase } = await getGroupContext(id);
  const exchange = await getMyExchange(id);
  if (!exchange.as_santa) notFound();
  const recipient = memberById.get(exchange.as_santa.receiver_id);
  if (!recipient) notFound();

  // RLS: the recipient's swipes are readable only to their Santa; ideas and saves only to me
  const [swipes, { data: ideaRun }, { data: saves }] = await Promise.all([
    loadSwipes(supabase, id, recipient.user_id),
    supabase
      .from("gift_idea_runs")
      .select("ideas")
      .eq("group_id", id)
      .eq("receiver_id", recipient.user_id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("santa_product_saves").select("product_key").eq("group_id", id).eq("receiver_id", recipient.user_id),
  ]);

  const parsed = GiftIdeaListSchema.safeParse(ideaRun?.ideas);
  const ideas = parsed.success ? parsed.data : [];
  const likes = rankLikes(swipes).filter((s) => s.category !== "experience");

  // superlikes first, then the best ideas, then the rest of the likes
  const candidates: RoundSource[] = [
    ...likes.filter((s) => s.verdict === "superlike").map((s) => like(s)),
    ...[...ideas]
      .sort((a, b) => b.match - a.match)
      .slice(0, MAX_IDEAS)
      .map((idea): RoundSource => ({
        title: idea.title,
        query: idea.searchQuery || idea.title,
        kind: "idea",
        budget: idea.priceMax,
      })),
    ...likes.filter((s) => s.verdict !== "superlike").map((s) => like(s)),
  ];
  const sources: RoundSource[] = [];
  for (const c of candidates) {
    if (!sources.some((s) => s.query.toLowerCase() === c.query.toLowerCase())) sources.push(c);
    if (sources.length >= MAX_SOURCES) break;
  }

  return (
    <div className="space-y-4">
      <Link
        href={`/groups/${id}/recipient`}
        className="inline-flex items-center gap-1 text-sm font-bold text-pine-900 hover:underline"
      >
        <ChevronLeft className="size-4" aria-hidden />
        {recipient.display_name}
      </Link>
      <PageTitle subtitle={px.santaRoundSubtitle}>{px.santaRoundTitle}</PageTitle>
      <ProductDeck
        groupId={id}
        mode="santa"
        sources={sources}
        takenUrls={[]}
        takenKeys={(saves ?? []).map((s) => s.product_key)}
      />
    </div>
  );
}

function like(s: { card_key: string; title: string }): RoundSource {
  return { title: s.title, query: productQueryFor(s.card_key, s.title), kind: "like" };
}
