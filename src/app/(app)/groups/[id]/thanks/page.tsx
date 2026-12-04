import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, PageTitle } from "@/components/ui";
import { getT } from "@/i18n/server";
import { getGroupContext, getMyExchange } from "@/lib/groups";
import { signGiftPhotos } from "@/lib/photos";
import { ThanksForm } from "../exchange-forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).thanks.title };
}

export default async function ThanksPage({ params }: PageProps<"/groups/[id]/thanks">) {
  const { id } = await params;
  const t = await getT();
  const { group, supabase } = await getGroupContext(id);
  if (group.status !== "drawn") notFound();
  const me = (await getMyExchange(id)).as_recipient;
  if (!me) notFound();
  const photos = await signGiftPhotos(supabase, [me.gift_photo_path]);

  return (
    <div className="space-y-4">
      <Link href={`/groups/${id}`} className="inline-block text-sm font-semibold text-pine-700 hover:text-pine-900">
        ← {group.name}
      </Link>
      <PageTitle subtitle={t.thanks.subtitle}>💌 {t.thanks.title}</PageTitle>
      <Card>
        <ThanksForm
          groupId={id}
          folder={me.thread_id}
          defaults={{
            message: me.thanks_message,
            photoPath: me.gift_photo_path,
            photoUrl: me.gift_photo_path ? (photos.get(me.gift_photo_path) ?? null) : null,
          }}
        />
      </Card>
    </div>
  );
}
