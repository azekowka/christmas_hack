import { CalendarDays, ChevronRight, Plus, Users, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, EmptyState, LinkButton, PageTitle } from "@/components/ui";
import { fmt, plural } from "@/i18n";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { runDueDraws } from "@/lib/draw/run";
import { formatDate, formatMoney } from "@/lib/format";
import { JoinByCodeForm } from "./join-form";

export const metadata: Metadata = { title: "Мои группы" };

export default async function GroupsPage() {
  const t = await getT();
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

      <div className="space-y-4">
        {groups.length === 0 ? (
          <Card>
            <EmptyState icon="🎄" title={t.groups.empty} text={t.groups.emptyHint} />
          </Card>
        ) : (
          groups.map(({ role, group: g }) => {
            const count = g!.group_members?.[0]?.count ?? 0;
            return (
              <Link key={g!.id} href={`/groups/${g!.id}`} className="block">
                <Card className="transition hover:-translate-y-0.5 hover:shadow-2xl">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="mb-1 flex flex-wrap gap-1.5">
                        <Badge tone={g!.status === "drawn" ? "berry" : "pine"}>
                          {g!.status === "drawn" ? `🎲 ${t.groups.statusDrawn}` : `✉️ ${t.groups.statusOpen}`}
                        </Badge>
                        {role === "organizer" ? <Badge tone="gold">👑 {t.common.organizer}</Badge> : null}
                      </div>
                      <h2 className="truncate text-xl font-extrabold">{g!.name}</h2>
                    </div>
                    <ChevronRight className="mt-6 size-5 shrink-0 text-stone-400" />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-4" />
                      {fmt(t.groups.membersCount, { count, members: plural(count, t.common.members) })}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Wallet className="size-4" />
                      {formatMoney(g!.budget, g!.currency)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="size-4" />
                      {t.groups.exchangeDate}: {formatDate(g!.exchange_date)}
                    </span>
                  </div>
                </Card>
              </Link>
            );
          })
        )}

        <Card className="space-y-4">
          <LinkButton href="/groups/new" size="lg" className="w-full">
            <Plus className="size-5" />
            {t.groups.create}
          </LinkButton>
          <div className="h-px bg-stone-200" />
          <JoinByCodeForm />
        </Card>
      </div>
    </>
  );
}
