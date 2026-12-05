import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Label9, PageTitle } from "@/components/ui";
import { groupsExtra } from "@/i18n/extra/groups";
import { getI18n } from "@/i18n/server";
import { addDays, todayIn } from "@/lib/format";
import { createGroup } from "../actions";
import { GroupForm } from "../group-form";
import "../groups.css";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.groupForm.createTitle };
}

export default async function NewGroupPage() {
  const { t, locale } = await getI18n();
  const x = groupsExtra[locale];
  const today = todayIn("Asia/Almaty");
  const christmas = `${today.slice(0, 4)}-12-25`;
  const exchangeDate = christmas >= addDays(today, 5) ? christmas : addDays(today, 14);
  const drawDate = addDays(today, 2) < exchangeDate ? addDays(today, 2) : today;

  return (
    <>
      <Link href="/groups" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-pine-800 hover:text-pine-950">
        <ArrowLeft className="size-4" />
        {t.group.back}
      </Link>
      <PageTitle>{t.groupForm.createTitle}</PageTitle>
      <section className="gp-sheet lay relative">
        <i aria-hidden className="tape" style={{ left: -14, top: -6, ["--r" as string]: "-30deg" }} />
        <div className="gp-hd mb-4">
          <span>{x.newParcel}</span>
          <Label9 className="!text-ink">{x.parcel}</Label9>
        </div>
        <GroupForm
          mode="create"
          action={createGroup}
          defaults={{ drawAtLocal: `${drawDate}T19:00`, exchangeDate }}
        />
      </section>
    </>
  );
}
