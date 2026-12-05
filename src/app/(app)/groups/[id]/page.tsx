import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Crown,
  Dices,
  Gauge,
  Ghost,
  Gift,
  HandCoins,
  Heart,
  Lock,
  Mail,
  MessageCircle,
  NotebookPen,
  PackageOpen,
  PartyPopper,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ActionButton } from "@/components/action-form";
import { CopyButton, ShareButton } from "@/components/client-ui";
import {
  Alert,
  Avatar,
  Badge,
  Bow,
  Card,
  CardTitle,
  Label9,
  LinkButton,
  ProgressBar,
  SantaAvatar,
  Stamp,
  Sticker,
  buttonClass,
  wrapFor,
} from "@/components/ui";
import { RevealGift } from "@/components/reveal-gift";
import { fmt, plural } from "@/i18n";
import { groupsExtra } from "@/i18n/extra/groups";
import { getI18n } from "@/i18n/server";
import { serverEnv } from "@/lib/env";
import { errorMessage } from "@/lib/errors";
import { daysUntil, formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { getGroupContext, getMyExchange } from "@/lib/groups";
import { signGiftPhotos } from "@/lib/photos";
import { botLink, joinStartParam, telegramShareLink } from "@/lib/telegram/links";
import { getOrigin } from "@/lib/url";
import { drawNow, leaveGroup, revealMyself, setGiftReceived } from "../actions";
import "../groups.css";
import { MemberList } from "./member-list";

export async function generateMetadata({ params }: PageProps<"/groups/[id]">): Promise<Metadata> {
  const { id } = await params;
  const { group } = await getGroupContext(id);
  return { title: group.name };
}

type Progress = { members: number; pairs: number; bought: number; received: number; revealed: number };

const delay = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

export default async function GroupPage({ params }: PageProps<"/groups/[id]">) {
  const { id } = await params;
  const { t, locale } = await getI18n();
  const x = groupsExtra[locale];
  const { group, members, memberById, isOrganizer, user, supabase } = await getGroupContext(id);
  const drawn = group.status === "drawn";
  const days = daysUntil(group.exchange_date, group.timezone);

  const [exchange, progressRes, revealsRes, overviewRes, itemsRes, exclusionsRes, poolsRes] = await Promise.all([
    drawn ? getMyExchange(id) : Promise.resolve(null),
    drawn ? supabase.rpc("get_group_progress", { p_group_id: id }) : Promise.resolve(null),
    drawn ? supabase.rpc("get_reveals", { p_group_id: id }) : Promise.resolve(null),
    isOrganizer ? supabase.rpc("get_members_overview", { p_group_id: id }) : Promise.resolve(null),
    supabase
      .from("wishlist_items")
      .select("id", { count: "exact", head: true })
      .eq("group_id", id)
      .eq("user_id", user.id),
    isOrganizer && !drawn
      ? supabase.from("exclusions").select("id", { count: "exact", head: true }).eq("group_id", id)
      : Promise.resolve(null),
    // RLS hides pools meant for me
    supabase.from("joint_gifts").select("id", { count: "exact", head: true }).eq("group_id", id),
  ]);

  const progress = (progressRes?.data ?? null) as Progress | null;
  const reveals = revealsRes?.data ?? [];
  const hasWishlist = new Map((overviewRes?.data ?? []).map((r) => [r.user_id, r.has_wishlist]));
  const myItems = itemsRes.count ?? 0;
  const recipient = exchange?.as_santa ? memberById.get(exchange.as_santa.receiver_id) : undefined;
  const revealedSanta = exchange?.as_recipient?.santa_id ? memberById.get(exchange.as_recipient.santa_id) : undefined;
  const photos = await signGiftPhotos(supabase, [
    exchange?.as_santa?.gift_photo_path,
    exchange?.as_recipient?.gift_photo_path,
    ...reveals.map((r) => r.gift_photo_path),
  ]);
  const photo = (path: string | null | undefined) => (path ? photos.get(path) : undefined);
  const pools = poolsRes.count ?? 0;
  const origin = await getOrigin();
  const inviteUrl = `${origin}/join/${group.invite_code}`;
  const telegramBot = serverEnv.telegram()?.username ?? null;
  const shareText = fmt(t.group.shareText, { name: group.name, code: group.invite_code });
  const daysText =
    days > 0
      ? fmt(t.group.daysLeft, { count: days, days: plural(days, t.common.days, locale) })
      : days === 0
        ? t.group.today
        : t.group.exchangePassed;
  const recipientWrap = recipient ? wrapFor(recipient.display_name) : null;

  return (
    <div className="space-y-5">
      <Link href="/groups" className="inline-flex items-center gap-1 text-sm font-semibold text-pine-800 hover:text-pine-950">
        <ArrowLeft className="size-4" />
        {t.group.back}
      </Link>

      {/* ---------------- header: the shipping label ---------------- */}
      <div className="gp-parcel lay">
        <i aria-hidden className="tape" style={{ left: -26, top: -10, width: 52, ["--r" as string]: "-38deg" }} />
        <div className="gp-label">
          <div className="gp-hd">
            <span>{x.parcel}</span>
            <span>№ {group.id.slice(0, 6).toUpperCase()}</span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <Stamp tone={drawn ? "red" : "green"} rotate={-4} slam={drawn}>
              {drawn ? t.groups.statusDrawn : t.groups.statusOpen}
            </Stamp>
            {isOrganizer ? (
              <Badge tone="gold">
                <Crown className="size-3" />
                {t.common.organizer}
              </Badge>
            ) : null}
          </div>
          <Label9 className="mt-3 block">{x.groupField}</Label9>
          <h1 className="gp-title">{group.name}</h1>
          {group.description ? <p className="mt-2 whitespace-pre-line text-sm text-pine-800">{group.description}</p> : null}

          <dl className="gp-facts">
            {[
              { icon: Wallet, label: t.group.budget, value: <>{formatMoney(group.budget, group.currency, locale)}</> },
              {
                icon: Sparkles,
                label: t.group.drawAt,
                value:
                  drawn && group.drawn_at ? (
                    <span className="inline-flex items-center gap-1">
                      {t.group.drawnAt}
                      <Check className="size-3.5 text-fir" />
                    </span>
                  ) : (
                    <>{formatDateTime(group.draw_at, group.timezone, locale)}</>
                  ),
              },
              { icon: CalendarDays, label: t.group.exchangeDate, value: <>{formatDate(group.exchange_date, locale)}</> },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="gp-fact">
                <dt className="label9 flex shrink-0 items-center gap-1.5">
                  <Icon className="size-3.5" aria-hidden />
                  {label}
                </dt>
                <i aria-hidden />
                <dd className="gp-val min-w-0">{value}</dd>
              </div>
            ))}
          </dl>
          {days <= 0 ? <p className="mt-3 text-center text-sm font-bold text-berry-600">{daysText}</p> : null}
          <div className="gp-bar" aria-hidden>
            <i />
            <span>{group.id.slice(0, 8).toUpperCase()}</span>
          </div>
          {isOrganizer ? (
            <div className="mt-2 flex justify-end">
              <LinkButton href={`/groups/${id}/settings`} variant="ghost" size="sm">
                <Settings className="size-4" />
                {t.group.settings}
              </LinkButton>
            </div>
          ) : null}
        </div>
        {days > 0 ? (
          <Sticker className="gp-days text-[10px] font-extrabold" rotate={9} color="var(--color-tang)">
            <span aria-label={daysText}>
              <b className="block font-display text-[26px] leading-[.95]" aria-hidden>
                {days}
              </b>
              <span aria-hidden>{plural(days, t.common.days, locale)}</span>
            </span>
          </Sticker>
        ) : null}
      </div>

      {/* ---------------- before the draw ---------------- */}
      {!drawn ? (
        <>
          <section className="lay" style={delay(80)}>
            <div className="mb-3 flex items-center gap-2 px-1">
              <Mail className="size-5 text-berry-500" aria-hidden />
              <h2 className="text-xl font-black text-pine-950">{t.group.inviteTitle}</h2>
            </div>
            <div className="gp-coupon">
              <div className="gp-coupon-top">
                <Label9>{t.group.inviteCode}</Label9>
                <div className="gp-code mt-1" data-testid="invite-code">
                  {group.invite_code}
                </div>
                <p className="mt-2 text-sm text-muted">{t.group.inviteText}</p>
              </div>
              <div className="gp-coupon-bot">
                <p className="mb-2 text-center font-hand text-xl leading-none text-muted">{x.tearHere}</p>
                <div className="flex flex-wrap justify-center gap-2">
                  <ShareButton url={inviteUrl} text={shareText} />
                  {telegramBot ? (
                    // through the bot: the invite opens right in the Mini App, no sign-up form
                    <a
                      href={telegramShareLink(botLink(telegramBot, joinStartParam(group.invite_code)), shareText)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonClass("secondary", "sm")}
                    >
                      <Send className="size-4" />
                      Telegram
                    </a>
                  ) : null}
                  <CopyButton value={inviteUrl} label={t.group.inviteLink} />
                  <CopyButton value={group.invite_code} label={t.group.inviteCode} />
                </div>
                {isOrganizer ? (
                  <LinkButton href={`/groups/${id}/invites`} variant="ghost" size="sm" className="mt-2 w-full">
                    <Users className="size-4" />
                    {t.group.inviteList}
                  </LinkButton>
                ) : null}
              </div>
            </div>
          </section>

          <Card className="gp-ribbon-card lay" style={delay(160)}>
            <div className="gp-ribbon-pad">
              <CardTitle icon={<Dices />}>{t.group.drawTitle}</CardTitle>
              {group.draw_error && isOrganizer ? (
                <Alert tone="warning" className="mb-3">
                  <b>{t.group.drawErrorTitle}:</b> {errorMessage(t, group.draw_error)}
                </Alert>
              ) : null}
              {isOrganizer ? (
                members.length < 3 ? (
                  <p className="text-sm text-muted">{fmt(t.group.drawNeedMore, { count: members.length })}</p>
                ) : (
                  <>
                    <p className="mb-4 text-sm text-muted">{t.group.drawReady}</p>
                    <ActionButton action={drawNow.bind(null, id)} size="lg" className="w-full" confirm={t.group.drawConfirm}>
                      <Dices className="size-5" />
                      {t.group.drawNow}
                    </ActionButton>
                    <Link
                      href={`/groups/${id}/settings#exclusions`}
                      className="mt-3 block text-center text-sm font-semibold text-pine-800 underline decoration-dotted underline-offset-4"
                    >
                      {fmt(t.group.exclusionsLink, { count: exclusionsRes?.count ?? 0 })}
                    </Link>
                  </>
                )
              ) : (
                <p className="text-sm text-muted">
                  {fmt(t.group.drawWaiting, { date: formatDateTime(group.draw_at, group.timezone, locale) })}
                </p>
              )}
            </div>
          </Card>
        </>
      ) : null}

      {/* ---------------- after the draw ---------------- */}
      {drawn && exchange ? (
        <>
          {recipient && exchange.as_santa && recipientWrap ? (
            <div className="lay" style={delay(80)}>
              <div className="gp-gift">
                <div className="paper-shadow">
                  <div
                    className="gp-gift-paper zigb pb-9"
                    style={{ "--gp-wrap": `var(--w-${recipientWrap.wrap})` } as CSSProperties}
                  >
                    <Bow className="gp-bow" />
                    <span aria-hidden className="twine" />
                    <div className="paper-shadow w-full" style={{ display: "flex", justifyContent: "center" }}>
                      <div className="tag gp-tagbody text-center">
                        <Label9 className="block !text-berry-600">{t.group.youGiveTo}</Label9>
                        <div className="mt-3 flex justify-center">
                          <Avatar name={recipient.display_name} url={recipient.avatar_url} size={56} />
                        </div>
                        <p
                          className="mt-2 font-hand text-[40px] leading-none font-bold break-words text-berry-600"
                          data-testid="recipient-name"
                        >
                          {recipient.display_name}
                        </p>
                        <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                          {exchange.as_santa.gift_bought_at ? (
                            <Badge>
                              <Gift className="size-3" />
                              {t.recipient.boughtDone}
                            </Badge>
                          ) : null}
                          {exchange.as_santa.gift_sent_at ? <Badge>{t.group.giftSentBadge}</Badge> : null}
                          {exchange.as_santa.gift_received_at ? (
                            <Badge tone="gold">
                              <PartyPopper className="size-3" />
                              {t.group.giftReceivedDone}
                            </Badge>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="gp-slip">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <LinkButton href={`/groups/${id}/recipient`} variant="primary">
                      <Gift className="size-4" />
                      {t.group.openRecipient}
                    </LinkButton>
                    <LinkButton href={`/groups/${id}/chat/recipient`} variant="secondary">
                      <MessageCircle className="size-4" />
                      {t.group.chatWithRecipient}
                      {exchange.as_santa.unread > 0 ? <Badge tone="berry">{exchange.as_santa.unread}</Badge> : null}
                    </LinkButton>
                  </div>
                  {exchange.as_santa.thanks_at ? (
                    <Link
                      href={`/groups/${id}/recipient`}
                      className="pressable mt-3 flex items-center gap-3 rounded-md bg-[#ffe9a8] p-3 shadow-[0_3px_4px_-2px_rgb(60_35_10/0.4)] -rotate-[0.6deg]"
                    >
                      {photo(exchange.as_santa.gift_photo_path) ? (
                        // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
                        <img
                          src={photo(exchange.as_santa.gift_photo_path)}
                          alt=""
                          className="size-14 shrink-0 rounded-sm object-cover ring-4 ring-white"
                        />
                      ) : (
                        <Heart className="size-6 shrink-0 text-berry-500" />
                      )}
                      <span className="min-w-0">
                        <span className="block text-sm font-bold">
                          {fmt(t.group.thanksFrom, { name: recipient.display_name })}
                        </span>
                        {exchange.as_santa.thanks_message ? (
                          <span className="line-clamp-2 font-hand text-xl leading-5 text-pine-800">
                            {exchange.as_santa.thanks_message}
                          </span>
                        ) : null}
                      </span>
                    </Link>
                  ) : null}
                </div>
              </div>
            </div>
          ) : (
            <Alert tone="warning">{t.group.noAssignment}</Alert>
          )}

          {exchange.as_recipient ? (
            <section className="gp-env lay" style={delay(160)}>
              <div className="gp-env-flap" aria-hidden />
              <Sticker className="gp-wax" color="var(--color-berry-500)" rotate={-8}>
                {revealedSanta ? <Heart className="size-5" /> : <Lock className="size-5" />}
              </Sticker>
              <div className="gp-letter">
                <Label9 className="block !text-pine-800">{t.group.yourSanta}</Label9>
                {revealedSanta ? (
                  <RevealGift revealId={exchange.as_recipient.thread_id}>
                    <Avatar name={revealedSanta.display_name} url={revealedSanta.avatar_url} size={72} />
                    <p className="text-sm text-muted">{t.group.santaIs}</p>
                    <p className="font-hand text-4xl leading-none font-bold text-berry-600">{revealedSanta.display_name}</p>
                  </RevealGift>
                ) : (
                  <div className="mt-3 flex items-center gap-3">
                    <SantaAvatar size={56} label={t.chat.santaName} />
                    <div>
                      <p className="font-display text-lg leading-tight font-black">{t.group.yourSantaHidden}</p>
                      <p className="mt-0.5 text-sm text-muted">
                        {exchange.as_recipient.gift_bought ? t.group.santaBought : t.group.santaNotBought}
                      </p>
                    </div>
                  </div>
                )}

                {exchange.as_recipient.gift_sent_at && !exchange.as_recipient.gift_received_at ? (
                  <div className="gp-note mt-4">
                    <p className="flex items-center gap-2 font-bold">
                      <PackageOpen className="size-5 text-berry-500" />
                      {t.group.giftSent}
                    </p>
                    {exchange.as_recipient.delivery_note ? (
                      <p className="mt-2 text-sm whitespace-pre-line">
                        <span className="text-muted">{t.group.santaNote}:</span> {exchange.as_recipient.delivery_note}
                      </p>
                    ) : null}
                    {exchange.as_recipient.pickup_code ? (
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <span className="gp-pick">{exchange.as_recipient.pickup_code}</span>
                        <span className="min-w-0 flex-1 text-xs text-pine-800">
                          <b className="block text-pine-950">{t.group.pickupCode}</b>
                          {t.group.pickupCodeHint}
                        </span>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  <LinkButton href={`/groups/${id}/chat/santa`} variant="secondary">
                    <MessageCircle className="size-4" />
                    {t.group.chatWithSanta}
                    {exchange.as_recipient.unread > 0 ? <Badge tone="berry">{exchange.as_recipient.unread}</Badge> : null}
                  </LinkButton>
                  {exchange.as_recipient.gift_received_at ? (
                    <LinkButton href={`/groups/${id}/thanks`} variant={exchange.as_recipient.thanks_at ? "secondary" : "gold"}>
                      <Heart className="size-4" />
                      {exchange.as_recipient.thanks_at ? t.group.editThanks : t.group.sayThanks}
                    </LinkButton>
                  ) : (
                    <ActionButton action={setGiftReceived.bind(null, id, true)} variant="gold" className="w-full">
                      <Gift className="size-4" />
                      {t.group.giftReceived}
                    </ActionButton>
                  )}
                </div>
                {exchange.as_recipient.thanks_at ? (
                  <p className="mt-3 text-center text-sm font-semibold text-pine-800">{t.group.thanksSent}</p>
                ) : exchange.as_recipient.gift_received_at ? (
                  <ActionButton
                    action={setGiftReceived.bind(null, id, false)}
                    variant="ghost"
                    size="sm"
                    className="mt-2 w-full"
                  >
                    {t.group.giftReceivedDone} · {t.group.undo}
                  </ActionButton>
                ) : (
                  <Link
                    href={`/groups/${id}/wishlist#delivery`}
                    className="mt-3 flex items-center justify-center gap-1.5 text-sm font-semibold text-pine-800 underline decoration-dotted underline-offset-4"
                  >
                    <PackageOpen className="size-4" />
                    {t.group.deliveryTitle}
                  </Link>
                )}
              </div>
            </section>
          ) : null}

          {progress ? (
            <Card className="lay" style={delay(240)}>
              <i aria-hidden className="tape tape-green" style={{ right: -14, top: -6, ["--r" as string]: "26deg" }} />
              <CardTitle icon={<Gauge />}>{t.group.progressTitle}</CardTitle>
              <div className="space-y-3">
                <ProgressBar label={t.group.progressBought} value={progress.bought} max={progress.pairs} />
                <ProgressBar label={t.group.progressReceived} value={progress.received} max={progress.pairs} />
              </div>
              <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
                <Lock className="size-3.5 shrink-0" />
                {t.group.progressHint}
              </p>
            </Card>
          ) : null}

          <div className="grid gap-5 sm:grid-cols-2">
            <section className="gp-seal">
              <Sticker className="size-11" color="var(--color-fir)" rotate={10}>
                <ShieldCheck className="size-5" />
              </Sticker>
              <Label9 className="block">{x.sealed}</Label9>
              <h2 className="mt-1 pr-8 text-xl leading-tight font-black">{t.proof.title}</h2>
              <p className="mt-2 mb-3 text-sm text-muted">{t.proof.cardText}</p>
              <LinkButton href={`/groups/${id}/proof`} variant="secondary" className="w-full">
                {t.proof.open}
              </LinkButton>
            </section>

            <section className="mat gp-mat">
              <h2 className="flex items-center gap-2 text-xl leading-tight font-black !text-card">
                <Ghost className="size-5 text-tang" aria-hidden />
                {t.grinch.title}
              </h2>
              <p className="mt-2 mb-3 text-sm text-card/85">{t.grinch.cardText}</p>
              <LinkButton href={`/groups/${id}/grinch`} variant="gold" className="w-full">
                {t.grinch.open}
              </LinkButton>
            </section>
          </div>

          <Card>
            <CardTitle icon={<Sparkles />}>{t.group.revealTitle}</CardTitle>
            {days <= 0 ? (
              <>
                <p className="mb-3 text-sm text-muted">{t.group.revealText}</p>
                {exchange.as_santa ? (
                  exchange.as_santa.revealed_at ? (
                    <Alert tone="success" className="mb-3">
                      {t.group.revealDone}
                    </Alert>
                  ) : (
                    <ActionButton
                      action={revealMyself.bind(null, id)}
                      variant="gold"
                      className="mb-3 w-full"
                      confirm={t.group.revealConfirm}
                    >
                      <Gift className="size-4" />
                      {t.group.revealButton}
                    </ActionButton>
                  )
                ) : null}
              </>
            ) : (
              <p className="mb-3 text-sm text-muted">
                {fmt(t.group.revealBefore, { date: formatDate(group.exchange_date, locale) })}
              </p>
            )}
            <Label9 className="mb-3 block">{t.group.giftWallTitle}</Label9>
            {reveals.length === 0 ? (
              <p className="text-sm text-muted">{t.group.revealedNone}</p>
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2">
                {reveals.map((r, i) => {
                  const giver = memberById.get(r.giver_id);
                  const receiver = memberById.get(r.receiver_id);
                  const src = photo(r.gift_photo_path);
                  return (
                    <li
                      key={r.giver_id}
                      className="gp-pola"
                      style={{ "--r": `${i % 2 ? 1.2 : -1.2}deg` } as CSSProperties}
                    >
                      {src ? (
                        // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
                        <img src={src} alt="" className="aspect-[4/3] w-full object-cover" />
                      ) : null}
                      <div className="flex items-center gap-2 pt-2 text-sm">
                        <Avatar name={giver?.display_name ?? "?"} url={giver?.avatar_url} size={28} />
                        <b className="min-w-0 truncate">{giver?.display_name}</b>
                        <ArrowRight className="size-4 shrink-0 text-berry-500" aria-hidden />
                        <Avatar name={receiver?.display_name ?? "?"} url={receiver?.avatar_url} size={28} />
                        <b className="min-w-0 truncate">{receiver?.display_name}</b>
                      </div>
                      {r.thanks_message ? (
                        <p className="mt-1 line-clamp-3 font-hand text-xl leading-6 text-pine-800">“{r.thanks_message}”</p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </>
      ) : null}

      {/* ---------------- joint gifts: a ticket with a stub ---------------- */}
      <div className="paper-shadow">
        <section className="gp-ticket">
          <div className="gp-ticket-main">
            <h2 className="flex items-center gap-2 text-xl leading-tight font-black">
              <HandCoins className="size-5 shrink-0 text-berry-500" aria-hidden />
              {t.group.poolsTitle}
            </h2>
            <p className="mt-2 mb-3 text-sm text-muted">{t.group.poolsText}</p>
            <LinkButton href={`/groups/${id}/pools`} variant="secondary" size="sm" className="w-full">
              <HandCoins className="size-4" />
              {t.group.poolsOpen}
            </LinkButton>
          </div>
          <div className="gp-ticket-stub" aria-label={pools > 0 ? fmt(t.group.poolsCount, { count: pools }) : undefined}>
            {pools > 0 ? <b aria-hidden>{pools}</b> : null}
            <HandCoins className={pools > 0 ? "size-5" : "size-9"} aria-hidden />
          </div>
        </section>
      </div>

      {/* ---------------- my wishlist: a letter to Santa ---------------- */}
      <div className="paper-shadow">
        <section className="letter gp-letter-paper">
          <h2 className="flex items-center gap-2 font-hand text-[30px] leading-8 font-bold text-berry-600">
            <NotebookPen className="size-5 shrink-0" aria-hidden />
            {t.group.myWishlist}
          </h2>
          <p className="mb-4 text-pine-950">
            {myItems > 0 ? fmt(t.group.myWishlistItems, { count: myItems }) : t.group.myWishlistText}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <LinkButton href={`/groups/${id}/wishlist`} variant={myItems > 0 ? "secondary" : "primary"} className="w-full">
              {myItems > 0 ? t.group.editWishlist : t.group.fillWishlist}
            </LinkButton>
            <LinkButton href={`/groups/${id}/swipe`} variant="secondary" className="w-full">
              <Heart className="size-4 text-berry-500" />
              {t.gifts.entryCta}
            </LinkButton>
          </div>
        </section>
      </div>

      {/* ---------------- members: gifticons on a shelf ---------------- */}
      <Card>
        <CardTitle icon={<Users />} action={<Badge tone="gray">{members.length}</Badge>}>
          {t.group.membersTitle}
        </CardTitle>
        <MemberList
          members={members.map((m) => ({
            user_id: m.user_id,
            display_name: m.display_name,
            avatar_url: m.avatar_url,
            team: m.team,
            isMe: m.user_id === user.id,
            isOrganizer: m.role === "organizer",
            wishlist: isOrganizer && !drawn ? (hasWishlist.get(m.user_id) ?? false) : null,
          }))}
        />
      </Card>

      {!isOrganizer ? (
        <ActionButton
          action={leaveGroup.bind(null, id)}
          variant="danger"
          size="sm"
          className="mx-auto"
          formClassName="flex flex-col items-center"
          confirm={t.group.leaveConfirm}
        >
          {t.group.leave}
        </ActionButton>
      ) : null}
    </div>
  );
}
