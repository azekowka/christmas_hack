import { MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/action-form";
import { Alert, Avatar, Card, CardTitle, LinkButton } from "@/components/ui";
import { fmt } from "@/i18n";
import { getT } from "@/i18n/server";
import { formatMoney } from "@/lib/format";
import { getGroupContext, getMyExchange } from "@/lib/groups";
import { setGiftBought } from "../../actions";
import { WishlistItems } from "../wishlist-view";

export const metadata: Metadata = { title: "Мой получатель" };

export default async function RecipientPage({ params }: PageProps<"/groups/[id]/recipient">) {
  const { id } = await params;
  const t = await getT();
  const { group, memberById, supabase } = await getGroupContext(id);
  const exchange = await getMyExchange(id);
  if (!exchange.as_santa) notFound();
  const recipient = memberById.get(exchange.as_santa.receiver_id);
  if (!recipient) notFound();

  // RLS lets us read this wishlist only because we are this person's Santa
  const [{ data: items }, { data: info }] = await Promise.all([
    supabase
      .from("wishlist_items")
      .select("id, title, comment, url")
      .eq("group_id", id)
      .eq("user_id", recipient.user_id)
      .order("position"),
    supabase
      .from("wishlists")
      .select("interests, sizes, dont_gift")
      .eq("group_id", id)
      .eq("user_id", recipient.user_id)
      .maybeSingle(),
  ]);

  const bought = Boolean(exchange.as_santa.gift_bought_at);
  const empty = (items ?? []).length === 0 && !info?.interests && !info?.sizes && !info?.dont_gift;

  return (
    <div className="space-y-4">
      <Link href={`/groups/${id}`} className="inline-block text-sm font-semibold text-pine-700 hover:text-pine-900">
        ← {group.name}
      </Link>

      <Card className="text-center">
        <p className="text-sm font-bold text-berry-600">{t.recipient.title}</p>
        <div className="mt-3 flex flex-col items-center gap-2">
          <Avatar name={recipient.display_name} url={recipient.avatar_url} size={84} />
          <h1 className="text-3xl font-extrabold text-pine-900">{recipient.display_name}</h1>
          <p className="text-sm text-muted">
            {fmt(t.recipient.budgetHint, { budget: formatMoney(group.budget, group.currency) })}
          </p>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {bought ? (
            <ActionButton action={setGiftBought.bind(null, id, false)} variant="secondary" className="w-full">
              {t.recipient.boughtDone} · {t.group.undo}
            </ActionButton>
          ) : (
            <ActionButton action={setGiftBought.bind(null, id, true)} variant="primary" className="w-full">
              🎁 {t.recipient.bought}
            </ActionButton>
          )}
          <LinkButton href={`/groups/${id}/chat/recipient`} variant="secondary">
            <MessageCircle className="size-4" />
            {t.group.chatWithRecipient}
          </LinkButton>
        </div>
        <p className="mt-3 text-xs text-muted">{t.recipient.boughtHint}</p>
        {exchange.as_santa.gift_received_at ? (
          <Alert tone="success" className="mt-3">
            {t.recipient.received}
          </Alert>
        ) : null}
      </Card>

      <Card>
        <CardTitle icon="🎁">{t.recipient.wishes}</CardTitle>
        {empty ? (
          <p className="text-sm text-muted">{t.recipient.noWishes}</p>
        ) : (
          <div className="space-y-4">
            {(items ?? []).length > 0 ? <WishlistItems items={items ?? []} linkLabel={t.wishlist.link} /> : null}
            {info?.interests ? (
              <div>
                <p className="text-sm font-bold">✨ {t.recipient.interests}</p>
                <p className="whitespace-pre-line text-sm">{info.interests}</p>
              </div>
            ) : null}
            {info?.sizes ? (
              <div>
                <p className="text-sm font-bold">📏 {t.recipient.sizes}</p>
                <p className="text-sm">{info.sizes}</p>
              </div>
            ) : null}
            {info?.dont_gift ? (
              <Alert tone="error">
                <p className="font-bold">🚫 {t.recipient.dontGift}</p>
                <p className="whitespace-pre-line">{info.dont_gift}</p>
              </Alert>
            ) : null}
          </div>
        )}
      </Card>
    </div>
  );
}
