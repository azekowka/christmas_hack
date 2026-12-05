import type { Metadata } from "next";
import { CalendarDays, Gift, Users, Wallet } from "lucide-react";
import type { CSSProperties } from "react";
import { Alert, Bow, Card, Label9, LinkButton, wrapFor } from "@/components/ui";
import { fmt, plural } from "@/i18n";
import { groupsExtra } from "@/i18n/extra/groups";
import { getI18n, getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { formatDate, formatMoney } from "@/lib/format";
import "../../groups/groups.css";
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

  const x = groupsExtra[locale];
  const wrap = preview ? wrapFor(preview.group_id ?? preview.name).wrap : "snow";

  return (
    <div className="mx-auto max-w-md pt-4">
      {!preview ? (
        <Card className="text-center">
          <div className="mx-auto grid size-14 place-items-center rounded-full border-2 border-dashed border-pine-900/30 text-pine-700" aria-hidden>
            <Gift className="size-6" />
          </div>
          <p className="mt-2 font-display text-lg font-black">{t.join.title}</p>
          <Alert tone="error" className="mt-4">
            {t.join.notFound}
          </Alert>
          <LinkButton href="/groups" variant="secondary" className="mt-4 w-full">
            {t.nav.groups}
          </LinkButton>
        </Card>
      ) : (
        <div className="gp-invite lay paper-shadow" style={{ "--gp-wrap": `var(--w-${wrap})` } as CSSProperties}>
          <div className="gp-wrapband" aria-hidden>
            <Bow />
          </div>
          <div className="gp-invite-body text-center">
            <Label9 className="block">{x.invitation}</Label9>
            <h1 className="mt-1 text-[2rem] leading-[1.05] font-black break-words text-pine-950">{preview.name}</h1>
            <p className="mt-2 text-sm text-muted">{fmt(t.join.organizer, { name: preview.organizer_name })}</p>
            <ul className="my-5 border-t-[1.5px] border-dashed border-pine-950/30 text-left">
              {[
                { icon: Wallet, label: t.groups.budget, value: formatMoney(preview.budget, preview.currency, locale) },
                { icon: CalendarDays, label: t.groups.exchangeDate, value: formatDate(preview.exchange_date, locale) },
                {
                  icon: Users,
                  label: t.group.membersTitle,
                  value: `${preview.member_count} ${plural(preview.member_count, t.common.members, locale)}`,
                },
              ].map(({ icon: Icon, label, value }) => (
                <li key={label} className="flex items-baseline gap-2 pt-2.5">
                  <Label9 className="flex items-center gap-1.5">
                    <Icon className="size-3.5" aria-hidden />
                    {label}
                  </Label9>
                  <i aria-hidden className="flex-1 -translate-y-0.5 border-b-2 border-dotted border-pine-950/30" />
                  <b className="font-mono text-sm tabular-nums">{value}</b>
                </li>
              ))}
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
          </div>
        </div>
      )}
    </div>
  );
}
