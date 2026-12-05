import { MessageCircle, Undo2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/action-form";
import { Alert, Avatar, Badge, Card, CardTitle, LinkButton } from "@/components/ui";
import { fmt } from "@/i18n";
import { getI18n, getT } from "@/i18n/server";
import { formatMoney } from "@/lib/format";
import { isAiEnabled } from "@/lib/ai/claude";
import { GiftIdeaListSchema, type GiftIdea } from "@/lib/ai/gifts";
import { getGroupContext, getMyExchange } from "@/lib/groups";
import { loadSwipes } from "@/lib/gifts/profile";
import { signGiftPhotos } from "@/lib/photos";
import { setGiftBought } from "../../actions";
import { unmarkGiftSent } from "../../exchange-actions";
import { SendGiftForm } from "../exchange-forms";
import { WishlistItems } from "../wishlist-view";
import { GiftIdeas, RecipientTaste } from "./gift-helper";
import { GiftPicks } from "./gift-picks";
import { giftPicksEnabled } from "@/lib/ai/gift-picks";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).recipient.title };
}

export default async function RecipientPage({ params }: PageProps<"/groups/[id]/recipient">) {
  const { id } = await params;
  const { t, locale } = await getI18n();
  const { group, memberById, supabase } = await getGroupContext(id);
  const exchange = await getMyExchange(id);
  if (!exchange.as_santa) notFound();
  const recipient = memberById.get(exchange.as_santa.receiver_id);
  if (!recipient) notFound();

  // RLS lets us read this wishlist only because we are this person's Santa
  const me = exchange.as_santa;
  const [{ data: items }, { data: info }, { data: delivery }, photos, swipes, { data: ideaRun }] = await Promise.all([
    supabase
      .from("wishlist_items")
      .select("id, title, comment, url, image_url, price, currency")
      .eq("group_id", id)
      .eq("user_id", recipient.user_id)
      .order("position"),
    supabase
      .from("wishlists")
      .select("interests, sizes, dont_gift, swipe_summary")
      .eq("group_id", id)
      .eq("user_id", recipient.user_id)
      .maybeSingle(),
    supabase
      .from("delivery_preferences")
      .select("method, details")
      .eq("group_id", id)
      .eq("user_id", recipient.user_id)
      .maybeSingle(),
    signGiftPhotos(supabase, [me.gift_photo_path]),
    loadSwipes(supabase, id, recipient.user_id),
    // RLS: only my own runs, and only for my current recipient
    supabase
      .from("gift_idea_runs")
      .select("ideas")
      .eq("group_id", id)
      .eq("receiver_id", recipient.user_id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const parsedIdeas = GiftIdeaListSchema.safeParse(ideaRun?.ideas);
  const ideas: GiftIdea[] = parsedIdeas.success ? parsedIdeas.data : [];
  const photoUrl = me.gift_photo_path ? photos.get(me.gift_photo_path) : undefined;

  const bought = Boolean(exchange.as_santa.gift_bought_at);
  const empty = (items ?? []).length === 0 && !info?.interests && !info?.sizes && !info?.dont_gift;
  const thinProfile = empty && swipes.length === 0 && !info?.swipe_summary;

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
            {fmt(t.recipient.budgetHint, { budget: formatMoney(group.budget, group.currency, locale) })}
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

      {me.thanks_at ? (
        <Card className="ring-2 ring-gold-400/60">
          <CardTitle icon="💌">{t.recipient.thanksTitle}</CardTitle>
          {me.thanks_message ? (
            <blockquote className="text-lg leading-relaxed whitespace-pre-line text-pine-900">“{me.thanks_message}”</blockquote>
          ) : null}
          {photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage
            <img src={photoUrl} alt={t.thanks.photo} className="mt-3 max-h-96 w-full rounded-2xl bg-pine-50 object-contain" />
          ) : null}
        </Card>
      ) : null}

      <Card>
        <CardTitle icon="📦" action={me.gift_sent_at ? <Badge>{t.recipient.sentDone}</Badge> : null}>
          {t.recipient.sendTitle}
        </CardTitle>
        <div className="mb-4 rounded-2xl bg-pine-50 px-4 py-3">
          <p className="text-sm font-bold">{t.recipient.deliveryTitle}</p>
          {delivery ? (
            <>
              <p className="text-sm">{t.delivery.methods[delivery.method]}</p>
              {delivery.details ? <p className="mt-1 text-sm whitespace-pre-line text-muted">{delivery.details}</p> : null}
            </>
          ) : (
            <p className="text-sm text-muted">{t.recipient.deliveryEmpty}</p>
          )}
        </div>
        {me.gift_sent_at ? (
          <div className="space-y-3">
            {me.delivery_note ? <p className="text-sm whitespace-pre-line">“{me.delivery_note}”</p> : null}
            {me.pickup_code ? (
              <Alert tone="warning">
                <span className="font-mono text-2xl font-extrabold tracking-[0.3em] tabular-nums">{me.pickup_code}</span>
                <span className="block">{fmt(t.recipient.sentCode, { code: me.pickup_code })}</span>
              </Alert>
            ) : null}
            <ActionButton action={unmarkGiftSent.bind(null, id)} variant="ghost" size="sm" className="w-full">
              <Undo2 className="size-4" />
              {t.group.undo}
            </ActionButton>
          </div>
        ) : (
          <>
            <p className="mb-3 text-sm text-muted">{t.recipient.sendText}</p>
            <SendGiftForm groupId={id} />
          </>
        )}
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

      <RecipientTaste t={t} locale={locale} currency={group.currency} swipes={swipes} note={info?.swipe_summary ?? null} />

      <GiftIdeas
        t={t}
        locale={locale}
        currency={group.currency}
        groupId={id}
        ideas={ideas}
        aiEnabled={isAiEnabled()}
        thinProfile={thinProfile}
      />
      {giftPicksEnabled() ? <GiftPicks groupId={id} /> : null}
    </div>
  );
}
