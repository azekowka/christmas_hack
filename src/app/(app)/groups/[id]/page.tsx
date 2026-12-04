import { CalendarDays, Gift, MessageCircle, Settings, Sparkles, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/action-form";
import { CopyButton, ShareButton } from "@/components/client-ui";
import {
  Alert,
  Avatar,
  Badge,
  Card,
  CardTitle,
  LinkButton,
  ProgressBar,
  SantaAvatar,
} from "@/components/ui";
import { fmt, plural } from "@/i18n";
import { getT } from "@/i18n/server";
import { errorMessage } from "@/lib/errors";
import { daysUntil, formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { getGroupContext, getMyExchange } from "@/lib/groups";
import { getOrigin } from "@/lib/url";
import { drawNow, leaveGroup, revealMyself, setGiftReceived } from "../actions";

export async function generateMetadata({ params }: PageProps<"/groups/[id]">): Promise<Metadata> {
  const { id } = await params;
  const { group } = await getGroupContext(id);
  return { title: group.name };
}

type Progress = { members: number; pairs: number; bought: number; received: number; revealed: number };

export default async function GroupPage({ params }: PageProps<"/groups/[id]">) {
  const { id } = await params;
  const t = await getT();
  const { group, members, memberById, isOrganizer, user, supabase } = await getGroupContext(id);
  const drawn = group.status === "drawn";
  const days = daysUntil(group.exchange_date, group.timezone);

  const [exchange, progressRes, revealsRes, overviewRes, itemsRes, exclusionsRes] = await Promise.all([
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
  ]);

  const progress = (progressRes?.data ?? null) as Progress | null;
  const reveals = revealsRes?.data ?? [];
  const hasWishlist = new Map((overviewRes?.data ?? []).map((r) => [r.user_id, r.has_wishlist]));
  const myItems = itemsRes.count ?? 0;
  const recipient = exchange?.as_santa ? memberById.get(exchange.as_santa.receiver_id) : undefined;
  const revealedSanta = exchange?.as_recipient?.santa_id ? memberById.get(exchange.as_recipient.santa_id) : undefined;
  const origin = await getOrigin();
  const inviteUrl = `${origin}/join/${group.invite_code}`;

  return (
    <div className="space-y-4">
      <Link href="/groups" className="inline-block text-sm font-semibold text-pine-700 hover:text-pine-900">
        ← {t.group.back}
      </Link>

      {/* ---------------- header ---------------- */}
      <Card className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute -top-6 -right-4 text-7xl opacity-15">
          🎄
        </div>
        <div className="mb-2 flex flex-wrap gap-1.5">
          <Badge tone={drawn ? "berry" : "pine"}>
            {drawn ? `🎲 ${t.groups.statusDrawn}` : `✉️ ${t.groups.statusOpen}`}
          </Badge>
          {isOrganizer ? <Badge tone="gold">👑 {t.common.organizer}</Badge> : null}
        </div>
        <h1 className="text-2xl leading-tight font-extrabold text-pine-900 sm:text-3xl">{group.name}</h1>
        {group.description ? <p className="mt-2 whitespace-pre-line text-muted">{group.description}</p> : null}

        <dl className="mt-4 grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
          {[
            { icon: Wallet, label: t.group.budget, value: formatMoney(group.budget, group.currency) },
            {
              icon: Sparkles,
              label: t.group.drawAt,
              value: drawn && group.drawn_at ? `${t.group.drawnAt} ✓` : formatDateTime(group.draw_at, group.timezone),
            },
            { icon: CalendarDays, label: t.group.exchangeDate, value: formatDate(group.exchange_date) },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-center gap-2.5 rounded-2xl bg-pine-50 px-3 py-2">
              <Icon className="size-4 shrink-0 text-pine-600" />
              <div className="min-w-0">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="font-bold">{value}</dd>
              </div>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-center text-sm font-bold text-berry-600">
          {days > 0
            ? fmt(t.group.daysLeft, { count: days, days: plural(days, t.common.days) })
            : days === 0
              ? t.group.today
              : t.group.exchangePassed}
        </p>
        {isOrganizer ? (
          <div className="mt-3 flex justify-end">
            <LinkButton href={`/groups/${id}/settings`} variant="ghost" size="sm">
              <Settings className="size-4" />
              {t.group.settings}
            </LinkButton>
          </div>
        ) : null}
      </Card>

      {/* ---------------- before the draw ---------------- */}
      {!drawn ? (
        <>
          <Card>
            <CardTitle icon="✉️">{t.group.inviteTitle}</CardTitle>
            <p className="mb-3 text-sm text-muted">{t.group.inviteText}</p>
            <div className="mb-3 rounded-2xl border-2 border-dashed border-gold-500 bg-gold-100/50 p-3 text-center">
              <div className="text-xs font-bold tracking-wide text-muted uppercase">{t.group.inviteCode}</div>
              <div className="font-mono text-3xl font-extrabold tracking-[0.25em] text-pine-800" data-testid="invite-code">
                {group.invite_code}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <ShareButton url={inviteUrl} text={fmt(t.group.shareText, { name: group.name, code: group.invite_code })} />
              <CopyButton value={inviteUrl} label={t.group.inviteLink} />
              <CopyButton value={group.invite_code} label={t.group.inviteCode} />
            </div>
          </Card>

          <Card>
            <CardTitle icon="🎲">{t.group.drawTitle}</CardTitle>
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
                  <p className="mb-3 text-sm text-muted">{t.group.drawReady}</p>
                  <ActionButton action={drawNow.bind(null, id)} size="lg" className="w-full" confirm={t.group.drawConfirm}>
                    🎲 {t.group.drawNow}
                  </ActionButton>
                  <Link
                    href={`/groups/${id}/settings#exclusions`}
                    className="mt-3 block text-center text-sm font-semibold text-pine-700 hover:underline"
                  >
                    {fmt(t.group.exclusionsLink, { count: exclusionsRes?.count ?? 0 })}
                  </Link>
                </>
              )
            ) : (
              <p className="text-sm text-muted">
                {fmt(t.group.drawWaiting, { date: formatDateTime(group.draw_at, group.timezone) })}
              </p>
            )}
          </Card>
        </>
      ) : null}

      {/* ---------------- after the draw ---------------- */}
      {drawn && exchange ? (
        <>
          {recipient && exchange.as_santa ? (
            <Card className="ring-2 ring-berry-500/30">
              <p className="text-sm font-bold text-berry-600">{t.group.youGiveTo}</p>
              <div className="mt-2 flex items-center gap-3">
                <Avatar name={recipient.display_name} url={recipient.avatar_url} size={56} />
                <div className="min-w-0">
                  <p className="truncate text-2xl font-extrabold" data-testid="recipient-name">
                    {recipient.display_name}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {exchange.as_santa.gift_bought_at ? <Badge>🎁 {t.recipient.boughtDone}</Badge> : null}
                    {exchange.as_santa.gift_received_at ? <Badge tone="gold">🎉 {t.group.giftReceivedDone}</Badge> : null}
                  </div>
                </div>
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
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
            </Card>
          ) : (
            <Alert tone="warning">{t.group.noAssignment}</Alert>
          )}

          {exchange.as_recipient ? (
            <Card>
              <p className="text-sm font-bold text-pine-700">{t.group.yourSanta}</p>
              <div className="mt-2 flex items-center gap-3">
                {revealedSanta ? (
                  <Avatar name={revealedSanta.display_name} url={revealedSanta.avatar_url} size={56} />
                ) : (
                  <SantaAvatar size={56} />
                )}
                <div>
                  <p className="text-lg font-extrabold">
                    {revealedSanta
                      ? fmt(t.group.santaRevealed, { name: revealedSanta.display_name })
                      : t.group.yourSantaHidden}
                  </p>
                  <p className="text-sm text-muted">
                    {exchange.as_recipient.gift_bought ? t.group.santaBought : t.group.santaNotBought}
                  </p>
                </div>
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <LinkButton href={`/groups/${id}/chat/santa`} variant="secondary">
                  <MessageCircle className="size-4" />
                  {t.group.chatWithSanta}
                  {exchange.as_recipient.unread > 0 ? <Badge tone="berry">{exchange.as_recipient.unread}</Badge> : null}
                </LinkButton>
                {exchange.as_recipient.gift_received_at ? (
                  <ActionButton action={setGiftReceived.bind(null, id, false)} variant="ghost" className="w-full">
                    {t.group.giftReceivedDone} · {t.group.undo}
                  </ActionButton>
                ) : (
                  <ActionButton action={setGiftReceived.bind(null, id, true)} variant="gold" className="w-full">
                    🎁 {t.group.giftReceived}
                  </ActionButton>
                )}
              </div>
            </Card>
          ) : null}

          {progress ? (
            <Card>
              <CardTitle icon="📊">{t.group.progressTitle}</CardTitle>
              <div className="space-y-3">
                <ProgressBar label={t.group.progressBought} value={progress.bought} max={progress.pairs} />
                <ProgressBar label={t.group.progressReceived} value={progress.received} max={progress.pairs} />
              </div>
              <p className="mt-3 text-xs text-muted">🔒 {t.group.progressHint}</p>
            </Card>
          ) : null}

          <Card>
            <CardTitle icon="🔐">{t.proof.title}</CardTitle>
            <p className="mb-3 text-sm text-muted">{t.proof.cardText}</p>
            <LinkButton href={`/groups/${id}/proof`} variant="secondary" className="w-full">
              {t.proof.open}
            </LinkButton>
          </Card>

          <Card>
            <CardTitle icon="😈">{t.grinch.title}</CardTitle>
            <p className="mb-3 text-sm text-muted">{t.grinch.cardText}</p>
            <LinkButton href={`/groups/${id}/grinch`} variant="secondary" className="w-full">
              {t.grinch.open}
            </LinkButton>
          </Card>

          <Card>
            <CardTitle icon="✨">{t.group.revealTitle}</CardTitle>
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
                      🎅 {t.group.revealButton}
                    </ActionButton>
                  )
                ) : null}
              </>
            ) : (
              <p className="mb-3 text-sm text-muted">
                {fmt(t.group.revealBefore, { date: formatDate(group.exchange_date) })}
              </p>
            )}
            <p className="mb-2 text-sm font-bold">{t.group.revealedPairs}</p>
            {reveals.length === 0 ? (
              <p className="text-sm text-muted">{t.group.revealedNone}</p>
            ) : (
              <ul className="space-y-2">
                {reveals.map((r) => {
                  const giver = memberById.get(r.giver_id);
                  const receiver = memberById.get(r.receiver_id);
                  return (
                    <li key={r.giver_id} className="flex items-center gap-2 rounded-2xl bg-gold-100/60 px-3 py-2 text-sm">
                      <Avatar name={giver?.display_name ?? "?"} url={giver?.avatar_url} size={28} />
                      <b className="truncate">{giver?.display_name}</b>
                      <span aria-hidden>🎁→</span>
                      <Avatar name={receiver?.display_name ?? "?"} url={receiver?.avatar_url} size={28} />
                      <b className="truncate">{receiver?.display_name}</b>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </>
      ) : null}

      {/* ---------------- my wishlist ---------------- */}
      <Card>
        <CardTitle icon="📝">{t.group.myWishlist}</CardTitle>
        <p className="mb-3 text-sm text-muted">
          {myItems > 0 ? fmt(t.group.myWishlistItems, { count: myItems }) : t.group.myWishlistText}
        </p>
        <LinkButton href={`/groups/${id}/wishlist`} variant={myItems > 0 ? "secondary" : "primary"} className="w-full">
          {myItems > 0 ? t.group.editWishlist : t.group.fillWishlist}
        </LinkButton>
      </Card>

      {/* ---------------- members ---------------- */}
      <Card>
        <CardTitle icon="👥" action={<Badge tone="gray">{members.length}</Badge>}>
          {t.group.membersTitle}
        </CardTitle>
        <ul className="divide-y divide-pine-900/8">
          {members.map((m) => (
            <li key={m.user_id} className="flex items-center gap-3 py-2.5">
              <Avatar name={m.display_name} url={m.avatar_url} size={36} />
              <span className="min-w-0 flex-1 truncate font-semibold">
                {m.display_name}
                {m.user_id === user.id ? <span className="text-muted"> ({t.common.you})</span> : null}
              </span>
              {m.role === "organizer" ? <Badge tone="gold">👑</Badge> : null}
              {isOrganizer && !drawn ? (
                hasWishlist.get(m.user_id) ? (
                  <Badge>✓ {t.group.wishlistFilled}</Badge>
                ) : (
                  <Badge tone="gray">{t.group.wishlistEmpty}</Badge>
                )
              ) : null}
            </li>
          ))}
        </ul>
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
