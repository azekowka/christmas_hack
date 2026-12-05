import { Check, ChevronLeft, ExternalLink, EyeOff, Gift, Lock, LockOpen, PackagePlus, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ActionButton } from "@/components/action-form";
import { Avatar, Badge, Card, CardTitle, EmptyState, PageTitle, ProgressBar, Stamp } from "@/components/ui";
import { fmt, plural } from "@/i18n";
import { misc } from "@/i18n/extra/misc";
import { getI18n, getT } from "@/i18n/server";
import { formatMoney } from "@/lib/format";
import { getGroupContext } from "@/lib/groups";
import { deletePool, setContributionPaid, setPoolClosed, withdrawContribution } from "../../pool-actions";
import { ContributeForm, CreatePoolForm } from "./forms";
import "./mx-pools.css";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).pools.title };
}

function safeHref(url: string | null) {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export default async function PoolsPage({ params }: PageProps<"/groups/[id]/pools">) {
  const { id } = await params;
  const { t, locale } = await getI18n();
  const x = misc[locale];
  const { group, members, memberById, isOrganizer, user, supabase } = await getGroupContext(id);
  const money = (n: number) => formatMoney(n, group.currency, locale);

  // RLS: pools meant for me are invisible, contributions come with the pool
  const { data: pools } = await supabase
    .from("joint_gifts")
    .select("*, contributions:joint_gift_contributions(user_id, amount, paid_at, created_at)")
    .eq("group_id", id)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <Link
        href={`/groups/${id}`}
        className="inline-flex min-h-10 items-center gap-1 font-mono text-[11px] font-bold tracking-widest text-pine-950 uppercase hover:text-berry-600"
      >
        <ChevronLeft className="size-4" aria-hidden />
        {group.name}
      </Link>
      <PageTitle subtitle={t.pools.subtitle}>{t.pools.title}</PageTitle>

      {(pools ?? []).length === 0 ? (
        <Card className="lay">
          <EmptyState icon={<Gift />} title={t.pools.empty} />
        </Card>
      ) : null}

      {(pools ?? []).map((pool, index) => {
        const contributions = [...pool.contributions].sort((a, b) => a.created_at.localeCompare(b.created_at));
        const total = contributions.reduce((sum, c) => sum + c.amount, 0);
        const paid = contributions.filter((c) => c.paid_at).reduce((sum, c) => sum + c.amount, 0);
        const mine = contributions.find((c) => c.user_id === user.id);
        const isCreator = pool.created_by === user.id;
        const creator = pool.created_by ? memberById.get(pool.created_by) : undefined;
        const beneficiary = pool.for_user_id ? memberById.get(pool.for_user_id) : undefined;
        const open = !pool.closed_at;
        const href = safeHref(pool.url);

        return (
          <article
            key={pool.id}
            className={"mx-receipt paper-shadow lay" + (open ? "" : " mx-receipt--closed")}
            style={{ "--d": `${Math.min(index, 4) * 70}ms` } as CSSProperties}
          >
            <span
              className={"tape" + (index % 2 ? " tape-green" : "")}
              style={{ top: -9, left: 22, "--r": index % 2 ? "4deg" : "-4deg" } as CSSProperties}
              aria-hidden
            />
            <div className="mx-receipt-paper zigb">
              {!open ? (
                <span className="mx-receipt-stamp">
                  <Stamp tone="ink" rotate={7}>
                    {t.pools.closed}
                  </Stamp>
                </span>
              ) : null}
              {beneficiary ? (
                <div className={"mx-receipt-head" + (open ? "" : " pr-24")}>
                  <Badge tone="berry">
                    <EyeOff className="size-3" aria-hidden />
                    {fmt(t.pools.hiddenFrom, { name: beneficiary.display_name })}
                  </Badge>
                </div>
              ) : null}
              <h2 className={"mx-receipt-title" + (open ? "" : " pr-24")}>
                {pool.title}
              </h2>
              {creator ? (
                <p className="mt-1 font-mono text-[11px] tracking-wide text-muted">
                  {fmt(t.pools.createdBy, { name: creator.display_name })}
                </p>
              ) : null}
              {pool.description ? <p className="mt-3 text-sm whitespace-pre-line">{pool.description}</p> : null}
              {href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="mt-2 inline-flex min-h-8 max-w-full items-center gap-1 text-sm font-bold text-fir hover:underline"
                >
                  <ExternalLink className="size-3.5 shrink-0" />
                  <span className="truncate">{new URL(href).hostname}</span>
                </a>
              ) : null}

              <div className="mt-5">
                <ProgressBar
                  label={`${contributions.length} ${plural(contributions.length, t.pools.contributors, locale)}`}
                  value={total}
                  max={pool.target_amount ?? Math.max(total, 1)}
                  display={
                    pool.target_amount
                      ? fmt(t.pools.raised, { sum: money(total), target: money(pool.target_amount) })
                      : fmt(t.pools.raisedNoTarget, { sum: money(total) })
                  }
                />
              </div>

              {contributions.length > 0 ? (
                <>
                  <ul className="mx-lines">
                    {contributions.map((c) => {
                      const m = memberById.get(c.user_id);
                      return (
                        <li key={c.user_id} className="mx-line">
                          <div className="mx-line-main">
                            <Avatar name={m?.display_name ?? "?"} url={m?.avatar_url} size={28} />
                            <span className="mx-line-name">
                              {m?.display_name ?? "—"}
                              {c.user_id === user.id ? (
                                <span className="font-normal text-muted"> ({t.common.you})</span>
                              ) : null}
                            </span>
                            <span className="mx-leader" aria-hidden />
                            <span className="mx-amount">{money(c.amount)}</span>
                          </div>
                          <div className="mx-line-status">
                            {isCreator ? (
                              <ActionButton
                                action={setContributionPaid.bind(null, id, pool.id, c.user_id, !c.paid_at)}
                                variant={c.paid_at ? "ghost" : "secondary"}
                                size="sm"
                              >
                                {c.paid_at ? <Check className="size-4" /> : null}
                                {c.paid_at ? t.pools.paid : t.pools.markPaid}
                              </ActionButton>
                            ) : c.paid_at ? (
                              <Badge>
                                <Check className="size-3" aria-hidden />
                                {t.pools.paid}
                              </Badge>
                            ) : (
                              <Badge tone="gray">{t.pools.notPaid}</Badge>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="mx-total">
                    <span>{x.poolTotal}</span>
                    <span className="mx-leader" aria-hidden />
                    <span className="mx-amount">{money(total)}</span>
                  </div>
                  <p className="mt-2 text-right font-mono text-[11px] tracking-wide text-muted tabular-nums">
                    {fmt(t.pools.paidOf, { sum: money(paid) })}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-right font-mono text-[11px] tracking-wide text-muted tabular-nums">
                  {fmt(t.pools.paidOf, { sum: money(paid) })}
                </p>
              )}

              {open ? (
                <div className="mx-pledge space-y-2">
                  <ContributeForm groupId={id} giftId={pool.id} currency={group.currency} amount={mine?.amount ?? null} />
                  {mine && !mine.paid_at ? (
                    <ActionButton action={withdrawContribution.bind(null, id, pool.id)} variant="ghost" size="sm">
                      {t.pools.withdraw}
                    </ActionButton>
                  ) : null}
                  <p className="text-xs text-muted">{t.pools.paidHint}</p>
                </div>
              ) : null}

              {isCreator || isOrganizer ? (
                <div className="mx-receipt-foot">
                  {isCreator ? (
                    <ActionButton action={setPoolClosed.bind(null, id, pool.id, open)} variant="secondary" size="sm">
                      {open ? <Lock className="size-4" /> : <LockOpen className="size-4" />}
                      {open ? t.pools.close : t.pools.reopen}
                    </ActionButton>
                  ) : null}
                  <ActionButton
                    action={deletePool.bind(null, id, pool.id)}
                    variant="danger"
                    size="sm"
                    confirm={fmt(t.pools.deleteConfirm, { name: pool.title })}
                  >
                    <Trash2 className="size-4" />
                    {t.pools.delete}
                  </ActionButton>
                </div>
              ) : null}
            </div>
          </article>
        );
      })}

      <Card className="lay">
        <span className="tape tape-green" style={{ top: -9, right: 26, "--r": "5deg" } as CSSProperties} aria-hidden />
        <CardTitle icon={<PackagePlus />}>{t.pools.createTitle}</CardTitle>
        <CreatePoolForm
          groupId={id}
          currency={group.currency}
          members={members.filter((m) => m.user_id !== user.id)}
        />
      </Card>
    </div>
  );
}
