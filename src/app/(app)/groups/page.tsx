import { CalendarDays, Crown, Gift, Plus, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { EmptyState, Gifticon, Label9, LinkButton, PageTitle, Stamp, wrapFor } from "@/components/ui";
import { fmt, plural } from "@/i18n";
import { getI18n, getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { runDueDraws } from "@/lib/draw/run";
import { formatDate, formatMoney } from "@/lib/format";
import { JoinByCodeForm } from "./join-form";
import "./groups.css";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).groups.title };
}

const TILT = [-0.8, 0.6, -0.4, 0.9];
const MINIS = 6;

export default async function GroupsPage() {
  const { t, locale } = await getI18n();
  const { user, supabase } = await requireUser();

  const load = () =>
    supabase
      .from("group_members")
      .select(
        "role, group:groups(id, name, budget, currency, draw_at, exchange_date, status, draw_error, group_members(count))",
      )
      .eq("user_id", user.id)
      .order("joined_at", { ascending: false });

  let { data: rows } = await load();

  // draws whose time has come run now (server-side), before we render
  const due = (rows ?? [])
    .map((r) => r.group)
    .filter((g) => g && g.status === "open" && !g.draw_error && new Date(g.draw_at) <= new Date())
    .map((g) => g!.id);
  if (due.length > 0 && (await runDueDraws(due)) > 0) ({ data: rows } = await load());

  const groups = (rows ?? []).filter((r) => r.group);

  return (
    <>
      <PageTitle>{t.groups.title}</PageTitle>

      <div className="space-y-6">
        {groups.length === 0 ? (
          <div className="gp-sheet lay">
            <EmptyState icon={<Gift />} title={t.groups.empty} text={t.groups.emptyHint} />
          </div>
        ) : (
          groups.map(({ role, group: g }, i) => {
            const count = g!.group_members?.[0]?.count ?? 0;
            const drawn = g!.status === "drawn";
            const { wrap } = wrapFor(g!.id);
            return (
              <Link
                key={g!.id}
                href={`/groups/${g!.id}`}
                className="gp-pk lay"
                style={{ "--gp-r": `${TILT[i % TILT.length]}deg`, "--gp-wrap": `var(--w-${wrap})`, "--d": `${Math.min(i, 5) * 70}ms` } as CSSProperties}
              >
                <div className="paper-shadow">
                  <div className="gp-pk-band" aria-hidden />
                  <div className="gp-pk-body">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Label9 className="block">
                          {fmt(t.groups.membersCount, { count, members: plural(count, t.common.members, locale) })}
                        </Label9>
                        <h2 className="mt-0.5 text-2xl leading-[1.05] font-black break-words text-pine-950">{g!.name}</h2>
                      </div>
                      <Stamp tone={drawn ? "red" : "green"} rotate={5} className="mt-1 shrink-0">
                        {drawn ? t.groups.statusDrawn : t.groups.statusOpen}
                      </Stamp>
                    </div>
                    <div className="mt-3 grid gap-1 border-t-[1.5px] border-dashed border-pine-950/30 pt-2 font-mono text-[13px] font-bold tabular-nums">
                      <span className="flex items-center gap-2">
                        <Wallet className="size-3.5 shrink-0 text-muted" aria-hidden />
                        {formatMoney(g!.budget, g!.currency, locale)}
                      </span>
                      <span className="flex items-center gap-2">
                        <CalendarDays className="size-3.5 shrink-0 text-muted" aria-hidden />
                        <span className="sr-only">{t.groups.exchangeDate}:</span>
                        {formatDate(g!.exchange_date, locale)}
                      </span>
                    </div>
                    <div className="mt-3 flex items-end justify-between gap-2">
                      <div className="gp-minis" aria-hidden>
                        {Array.from({ length: Math.min(count, MINIS) }, (_, k) => (
                          <Gifticon key={k} seed={`${g!.id}-${k}`} size={30} />
                        ))}
                        {count > MINIS ? <span className="gp-more">+{count - MINIS}</span> : null}
                      </div>
                      {role === "organizer" ? (
                        <span className="inline-flex items-center gap-1 rounded-[5px] bg-gold-400 px-2 py-1 font-mono text-[10.5px] leading-none font-bold tracking-wider uppercase">
                          <Crown className="size-3" aria-hidden />
                          {t.common.organizer}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
              </Link>
            );
          })
        )}

        <section className="gp-sheet lay relative" style={{ "--d": "200ms" } as CSSProperties}>
          <i aria-hidden className="tape tape-green" style={{ left: -14, top: -6, ["--r" as string]: "-24deg" }} />
          <LinkButton href="/groups/new" size="lg" className="w-full">
            <Plus className="size-5" />
            {t.groups.create}
          </LinkButton>
          <hr className="gp-fold" />
          <JoinByCodeForm />
        </section>
      </div>
    </>
  );
}
