import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageTitle } from "@/components/ui";
import { getT } from "@/i18n/server";
import { addDays, todayIn } from "@/lib/format";
import { createGroup } from "../actions";
import { GroupForm } from "../group-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).groupForm.createTitle };
}

export default async function NewGroupPage() {
  const t = await getT();
  const today = todayIn("Asia/Almaty");
  const christmas = `${today.slice(0, 4)}-12-25`;
  const exchangeDate = christmas >= addDays(today, 5) ? christmas : addDays(today, 14);
  const drawDate = addDays(today, 2) < exchangeDate ? addDays(today, 2) : today;

  return (
    <>
      <Link href="/groups" className="mb-3 inline-block text-sm font-semibold text-pine-700 hover:text-pine-900">
        ← {t.group.back}
      </Link>
      <PageTitle>{t.groupForm.createTitle}</PageTitle>
      <Card>
        <GroupForm
          mode="create"
          action={createGroup}
          defaults={{ drawAtLocal: `${drawDate}T19:00`, exchangeDate }}
        />
      </Card>
    </>
  );
}
