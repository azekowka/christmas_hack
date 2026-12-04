import type { Metadata } from "next";
import { CalendarDays, Users, Wallet } from "lucide-react";
import { Alert, Card, LinkButton } from "@/components/ui";
import { fmt, plural } from "@/i18n";
import { getI18n, getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { formatDate, formatMoney } from "@/lib/format";
import { JoinButton } from "./join-button";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).join.title };
}

export default async function JoinPage({ params }: PageProps<"/join/[code]">) {
  const { code: rawCode } = await params;
  const code = decodeURIComponent(rawCode).slice(0, 32);
  const { t, locale } = await getI18n();
  const { supabase } = await requireUser();
  const { data } = await supabase.rpc("get_invite_preview", { p_code: code });
  const preview = data?.[0];

  return (
    <div className="mx-auto max-w-md pt-4">
      <Card className="text-center">
        <div className="text-6xl" aria-hidden>
          🎄
        </div>
        <p className="mt-2 text-sm font-bold text-berry-600">{t.join.title}</p>
        {!preview ? (
          <>
            <Alert tone="error" className="mt-4">
              {t.join.notFound}
            </Alert>
            <LinkButton href="/groups" variant="secondary" className="mt-4 w-full">
              {t.nav.groups}
            </LinkButton>
          </>
        ) : (
          <>
            <h1 className="mt-1 text-3xl font-extrabold text-pine-900">{preview.name}</h1>
            <p className="mt-1 text-sm text-muted">{fmt(t.join.organizer, { name: preview.organizer_name })}</p>
            <ul className="my-5 grid gap-2 text-left text-sm">
              <li className="flex items-center gap-2 rounded-2xl bg-pine-50 px-3 py-2">
                <Wallet className="size-4 text-pine-600" />
                {t.groups.budget}: <b>{formatMoney(preview.budget, preview.currency, locale)}</b>
              </li>
              <li className="flex items-center gap-2 rounded-2xl bg-pine-50 px-3 py-2">
                <CalendarDays className="size-4 text-pine-600" />
                {t.groups.exchangeDate}: <b>{formatDate(preview.exchange_date, locale)}</b>
              </li>
              <li className="flex items-center gap-2 rounded-2xl bg-pine-50 px-3 py-2">
                <Users className="size-4 text-pine-600" />
                <b>
                  {preview.member_count} {plural(preview.member_count, t.common.members, locale)}
                </b>
              </li>
            </ul>
            {preview.is_member ? (
              <>
                <Alert tone="success" className="mb-3">
                  {t.join.alreadyMember}
                </Alert>
                <LinkButton href={`/groups/${preview.group_id}`} className="w-full">
                  {t.join.openGroup}
                </LinkButton>
              </>
            ) : preview.status !== "open" ? (
              <Alert tone="warning">{t.join.closed}</Alert>
            ) : (
              <JoinButton code={code} />
            )}
          </>
        )}
      </Card>
    </div>
  );
}
