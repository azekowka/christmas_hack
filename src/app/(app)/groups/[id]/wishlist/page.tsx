import { ChevronLeft, Heart, Lock, PackageCheck, Plus, Search, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/action-form";
import { ProductSearch } from "@/components/product-strip";
import { Alert, Card, CardTitle, LinkButton, PageTitle } from "@/components/ui";
import { fmt } from "@/i18n";
import { giftsExtra } from "@/i18n/extra/gifts";
import { productsExtra } from "@/i18n/extra/products";
import { getI18n } from "@/i18n/server";
import { getGroupContext } from "@/lib/groups";
import { deleteWishlistItem } from "../../actions";
import { WishlistItems } from "../wishlist-view";
import { DeliveryForm } from "../exchange-forms";
import { AddItemForm, WishlistInfoForm } from "./forms";
import { LetterSheet, Postmark } from "./letter";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.wishlist.title };
}

function stampDate(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}.${m}.${y.slice(2)}`;
}

export default async function WishlistPage({ params, searchParams }: PageProps<"/groups/[id]/wishlist">) {
  const { id } = await params;
  const { welcome } = await searchParams;
  const { t, locale } = await getI18n();
  const x = giftsExtra[locale];
  const px = productsExtra[locale];
  const { group, user, profile, supabase } = await getGroupContext(id);

  const [{ data: items }, { data: info }, { data: delivery }, { data: swipes }] = await Promise.all([
    supabase
      .from("wishlist_items")
      .select("id, title, comment, url, image_url, price, currency")
      .eq("group_id", id)
      .eq("user_id", user.id)
      .order("position"),
    supabase.from("wishlists").select("interests, sizes, dont_gift").eq("group_id", id).eq("user_id", user.id).maybeSingle(),
    supabase.from("delivery_preferences").select("method, details").eq("group_id", id).eq("user_id", user.id).maybeSingle(),
    supabase.from("gift_swipes").select("verdict").eq("group_id", id).eq("user_id", user.id),
  ]);
  const seen = swipes?.length ?? 0;
  const likes = (swipes ?? []).filter((s) => s.verdict !== "dislike").length;
  const mark = <Postmark top={x.postmark} date={stampDate(group.draw_at)} bottom={group.name} />;

  return (
    <div className="space-y-5">
      <Link href={`/groups/${id}`} className="inline-flex items-center gap-1 text-sm font-bold text-pine-900 hover:underline">
        <ChevronLeft className="size-4" aria-hidden />
        {group.name}
      </Link>
      <PageTitle
        subtitle={
          <span className="inline-flex items-start gap-2">
            <Lock className="mt-1 size-4 shrink-0" aria-hidden />
            {t.wishlist.subtitle}
          </span>
        }
      >
        {t.wishlist.title}
      </PageTitle>
      {welcome ? <Alert tone="success">{fmt(t.wishlist.welcome, { name: group.name })}</Alert> : null}

      <section className="mat sw-entry lay rounded-lg p-5 shadow-[0_4px_0_#0e4f38,0_9px_10px_-4px_rgb(60_35_10/0.45)]">
        <h2 className="flex items-center gap-2 font-display text-xl leading-tight font-black">
          <Heart className="size-5 text-tang" aria-hidden />
          {t.gifts.entryTitle}
        </h2>
        <p className="mt-1 mb-4 text-sm text-card/90">
          {seen > 0 ? fmt(t.gifts.entryStats, { seen, likes }) : t.gifts.entryText}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <LinkButton href={`/groups/${id}/swipe`} variant={seen > 0 ? "secondary" : "primary"}>
            {t.gifts.entryCta}
          </LinkButton>
          {seen > 0 ? (
            <LinkButton href={`/groups/${id}/swipe/results`} variant="secondary">
              {t.gifts.seeResults}
            </LinkButton>
          ) : null}
        </div>
      </section>

      <LetterSheet postmark={mark} className="lay [--d:80ms]">
        <p>{x.letterGreeting}</p>
        <p>{(items ?? []).length === 0 ? t.wishlist.itemsEmpty : x.letterIntro}</p>
        {(items ?? []).length > 0 ? (
          <WishlistItems
            items={items ?? []}
            linkLabel={t.wishlist.link}
            action={(item) => (
              <ActionButton
                action={deleteWishlistItem.bind(null, id, item.id)}
                variant="ghost"
                size="sm"
                className="!px-2"
              >
                <Trash2 className="size-4" aria-label={t.wishlist.deleteItem} />
              </ActionButton>
            )}
          />
        ) : null}
        <p className="wl-sig">{profile.display_name}</p>
      </LetterSheet>

      <Card className="lay [--d:120ms]">
        <CardTitle icon={<Search />}>{px.searchTitle}</CardTitle>
        <p className="mb-3 text-sm text-muted">{px.searchText}</p>
        <ProductSearch groupId={id} mode="wishlist" />
      </Card>

      <Card className="lay [--d:160ms]">
        <CardTitle icon={<Plus />}>{x.addWish}</CardTitle>
        <AddItemForm groupId={id} />
      </Card>

      <WishlistInfoForm
        groupId={id}
        defaults={info ?? { interests: null, sizes: null, dont_gift: null }}
        signature={profile.display_name}
      />

      <Card id="delivery" className="scroll-mt-20">
        <CardTitle icon={<PackageCheck />}>{t.group.deliveryTitle}</CardTitle>
        <p className="mb-3 text-sm text-muted">{t.group.deliveryText}</p>
        <DeliveryForm groupId={id} defaults={delivery ?? { method: "in_person", details: null }} />
      </Card>
    </div>
  );
}
