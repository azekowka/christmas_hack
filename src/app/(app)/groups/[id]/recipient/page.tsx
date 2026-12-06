import { Ban, ChevronLeft, Gift, Mail, MessageCircle, Package, Undo2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/action-form";
import { Alert, Avatar, Badge, Card, CardTitle, Label9, LinkButton, Stamp } from "@/components/ui";
import { fmt } from "@/i18n";
import { giftsExtra } from "@/i18n/extra/gifts";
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
import { LetterSheet, Postmark } from "../wishlist/letter";
import { GiftIdeas, RecipientTaste } from "./gift-helper";
import { GiftPicks } from "./gift-picks";
import { giftPicksEnabled } from "@/lib/ai/gift-picks";
import { fromProductRow } from "@/lib/products/store";
import { toProductView } from "@/lib/products/view";
import { SavedProducts } from "./saved-products";
import "./recipient.css";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).recipient.title };
}

export default async function RecipientPage({ params }: PageProps<"/groups/[id]/recipient">) {
  const { id } = await params;
  const { t, locale } = await getI18n();
  const x = giftsExtra[locale];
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
  // RLS: products I set aside, only for my current recipient
  const { data: saves } = await supabase
    .from("santa_product_saves")
    .select("product_key")
    .eq("group_id", id)
    .eq("receiver_id", recipient.user_id)
    .order("created_at", { ascending: false });
  const savedKeys = (saves ?? []).map((s) => s.product_key);
  const { data: savedRows } = savedKeys.length
    ? await supabase
        .from("marketplace_products")
        .select("key, marketplace, external_id, title, brand, price, old_price, currency, rating, reviews, image_url, url, updated_at")
        .in("key", savedKeys)
    : { data: [] };
  const savedByKey = new Map((savedRows ?? []).flatMap((r) => fromProductRow(r) ?? []).map((p) => [p.key, p]));
  const saved = savedKeys.flatMap((k) => {
    const p = savedByKey.get(k);
    return p ? [toProductView(p, { currency: group.currency, budget: group.budget })] : [];
  });
  const parsedIdeas = GiftIdeaListSchema.safeParse(ideaRun?.ideas);
  const ideas: GiftIdea[] = parsedIdeas.success ? parsedIdeas.data : [];
  const photoUrl = me.gift_photo_path ? photos.get(me.gift_photo_path) : undefined;

  const bought = Boolean(exchange.as_santa.gift_bought_at);
  const sent = Boolean(me.gift_sent_at);
  const received = Boolean(exchange.as_santa.gift_received_at);
  const empty = (items ?? []).length === 0 && !info?.interests && !info?.sizes && !info?.dont_gift;
  const thinProfile = empty && swipes.length === 0 && !info?.swipe_summary;
  const drawDate = group.draw_at.slice(0, 10).split("-");

  return (
    <div className="space-y-5">
      <Link href={`/groups/${id}`} className="inline-flex items-center gap-1 text-sm font-bold text-pine-900 hover:underline">
        <ChevronLeft className="size-4" aria-hidden />
        {group.name}
      </Link>

      <section className="rc-parcel lay">
        <span aria-hidden className="tape" style={{ top: -9, right: 28, "--r": "5deg" } as import("react").CSSProperties} />
        <Label9>
          {x.parcelLabel} · {t.recipient.title}
        </Label9>
        <div className="mt-3 flex items-center gap-4">
          <Avatar name={recipient.display_name} url={recipient.avatar_url} size={84} />
          <div className="min-w-0">
            <Label9>{x.parcelTo}</Label9>
            <h1 className="font-display text-3xl leading-[1.05] font-black break-words text-pine-950">{recipient.display_name}</h1>
          </div>
        </div>
        <div className="rc-row">
          <Label9>{x.parcelBudget}</Label9>
          <b>{formatMoney(group.budget, group.currency, locale)}</b>
        </div>
        <div className={received || sent || bought ? "rc-stamps" : "hidden"} aria-live="polite">
          {received ? <Stamp tone="ink" rotate={6}>{x.stampReceived}</Stamp> : null}
          {sent ? (
            <Stamp tone="red" rotate={-9} slam>
              {x.stampSent}
            </Stamp>
          ) : bought ? (
            <Stamp tone="green" rotate={-7} slam>
              {x.stampBought}
            </Stamp>
          ) : null}
        </div>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {bought ? (
            <ActionButton action={setGiftBought.bind(null, id, false)} variant="secondary" className="w-full">
              {t.recipient.boughtDone} · {t.group.undo}
            </ActionButton>
          ) : (
            <ActionButton action={setGiftBought.bind(null, id, true)} variant="primary" className="w-full">
              <Gift className="size-4" />
              {t.recipient.bought}
            </ActionButton>
          )}
          <LinkButton href={`/groups/${id}/chat/recipient`} variant="secondary">
            <MessageCircle className="size-4" />
            {t.group.chatWithRecipient}
          </LinkButton>
        </div>
        <p className="mt-3 text-xs text-muted">{t.recipient.boughtHint}</p>
        {received ? (
          <Alert tone="success" className="mt-3">
            {t.recipient.received}
          </Alert>
        ) : null}
        <div aria-hidden className="rc-barcode" />
      </section>

      {me.thanks_at ? (
        <section className="rc-post lay">
          <h2 className="mb-2 flex items-center gap-2 font-display text-xl font-black text-pine-950">
            <Mail className="size-5 text-berry-500" aria-hidden />
            {t.recipient.thanksTitle}
          </h2>
          {me.thanks_message ? <blockquote className="rc-hand">“{me.thanks_message}”</blockquote> : null}
          {photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage
            <img src={photoUrl} alt={t.thanks.photo} className="rc-polaroid" />
          ) : null}
        </section>
      ) : null}

      <Card>
        <CardTitle icon={<Package />} action={sent ? <Badge>{t.recipient.sentDone}</Badge> : null}>
          {t.recipient.sendTitle}
        </CardTitle>
        <div className="rc-slip mb-4">
          <Label9>{t.recipient.deliveryTitle}</Label9>
          {delivery ? (
            <>
              <p className="mt-1 text-sm font-semibold">{t.delivery.methods[delivery.method]}</p>
              {delivery.details ? <p className="mt-1 text-sm whitespace-pre-line text-muted">{delivery.details}</p> : null}
            </>
          ) : (
            <p className="mt-1 text-sm text-muted">{t.recipient.deliveryEmpty}</p>
          )}
        </div>
        {sent ? (
          <div className="space-y-3">
            {me.delivery_note ? <p className="rc-hand">“{me.delivery_note}”</p> : null}
            {me.pickup_code ? (
              <div className="rc-code" role="status">
                <b>{me.pickup_code}</b>
                <span className="mt-1 block text-sm">{fmt(t.recipient.sentCode, { code: me.pickup_code })}</span>
              </div>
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

      <div>
        <h2 className="font-display text-2xl leading-tight font-black text-pine-950">
          {fmt(x.letterFrom, { name: recipient.display_name })}
        </h2>
        <p className="label9 mt-1 !text-pine-800">{x.letterOnlyYou}</p>
      </div>
      <LetterSheet
        postmark={<Postmark top={x.postmark} date={`${drawDate[2]}.${drawDate[1]}.${drawDate[0].slice(2)}`} bottom={group.name} />}
      >
        {empty ? (
          <>
            <p>{x.letterGreeting}</p>
            <p className="wl-cm">{t.recipient.noWishes}</p>
          </>
        ) : (
          <>
            <p>{x.letterGreeting}</p>
            {(items ?? []).length > 0 ? (
              <>
                <p>{t.recipient.wishes}:</p>
                <WishlistItems items={items ?? []} linkLabel={t.wishlist.link} />
              </>
            ) : null}
            {info?.interests ? (
              <p className="whitespace-pre-line">
                {t.recipient.interests}: {info.interests}
              </p>
            ) : null}
            {info?.sizes ? (
              <p>
                {t.recipient.sizes}: {info.sizes}
              </p>
            ) : null}
            {info?.dont_gift ? (
              <p className="wl-no whitespace-pre-line">
                <Ban className="mr-1.5 inline size-4 -translate-y-px" aria-hidden />
                {t.recipient.dontGift}: {info.dont_gift}
              </p>
            ) : null}
          </>
        )}
        <p className="wl-sig">{recipient.display_name}</p>
      </LetterSheet>

      <RecipientTaste
        t={t}
        locale={locale}
        currency={group.currency}
        swipes={swipes}
        note={info?.swipe_summary ?? null}
        roundHref={`/groups/${id}/recipient/products`}
      />

      <GiftIdeas
        t={t}
        locale={locale}
        currency={group.currency}
        groupId={id}
        ideas={ideas}
        aiEnabled={isAiEnabled()}
        thinProfile={thinProfile}
        savedKeys={savedKeys}
      />
      <SavedProducts groupId={id} locale={locale} saved={saved} />
      {giftPicksEnabled() ? <GiftPicks groupId={id} /> : null}
    </div>
  );
}
