import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Gifticon, Label9, PageTitle } from "@/components/ui";
import { giftsExtra } from "@/i18n/extra/gifts";
import { getI18n } from "@/i18n/server";
import { getGroupContext, getMyExchange } from "@/lib/groups";
import { signGiftPhotos } from "@/lib/photos";
import { Postmark } from "../wishlist/letter";
import { ThanksForm } from "../exchange-forms";
import "./thanks.css";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.thanks.title };
}

export default async function ThanksPage({ params }: PageProps<"/groups/[id]/thanks">) {
  const { id } = await params;
  const { t, locale } = await getI18n();
  const x = giftsExtra[locale];
  const { group, supabase } = await getGroupContext(id);
  if (group.status !== "drawn") notFound();
  const me = (await getMyExchange(id)).as_recipient;
  if (!me) notFound();
  const photos = await signGiftPhotos(supabase, [me.gift_photo_path]);
  const [y, m, d] = group.draw_at.slice(0, 10).split("-");

  return (
    <div className="space-y-5">
      <Link href={`/groups/${id}`} className="inline-flex items-center gap-1 text-sm font-bold text-pine-900 hover:underline">
        <ChevronLeft className="size-4" aria-hidden />
        {group.name}
      </Link>
      <PageTitle subtitle={t.thanks.subtitle}>{t.thanks.title}</PageTitle>
      <section className="th-card lay">
        <div className="th-head">
          <div className="min-w-0">
            <Label9>{x.postcard}</Label9>
            <p className="th-to mt-1">{x.postcardTo}</p>
          </div>
          <div className="th-stamp" aria-hidden>
            <Gifticon seed={group.name} size={44} />
          </div>
        </div>
        <Postmark top={x.postmark} date={`${d}.${m}.${y.slice(2)}`} bottom={group.name} />
        <div className="th-lines" aria-hidden />
        <ThanksForm
          groupId={id}
          folder={me.thread_id}
          defaults={{
            message: me.thanks_message,
            photoPath: me.gift_photo_path,
            photoUrl: me.gift_photo_path ? (photos.get(me.gift_photo_path) ?? null) : null,
          }}
        />
      </section>
    </div>
  );
}
