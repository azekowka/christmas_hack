import { Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/action-form";
import { Alert, Card, CardTitle, LinkButton, PageTitle } from "@/components/ui";
import { fmt } from "@/i18n";
import { getT } from "@/i18n/server";
import { getGroupContext } from "@/lib/groups";
import { deleteWishlistItem } from "../../actions";
import { WishlistItems } from "../wishlist-view";
import { DeliveryForm } from "../exchange-forms";
import { AddItemForm, WishlistInfoForm } from "./forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).wishlist.title };
}

export default async function WishlistPage({ params, searchParams }: PageProps<"/groups/[id]/wishlist">) {
  const { id } = await params;
  const { welcome } = await searchParams;
  const t = await getT();
  const { group, user, supabase } = await getGroupContext(id);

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

  return (
    <div className="space-y-4">
      <Link href={`/groups/${id}`} className="inline-block text-sm font-semibold text-pine-700 hover:text-pine-900">
        ← {group.name}
      </Link>
      <PageTitle subtitle={`🔒 ${t.wishlist.subtitle}`}>{t.wishlist.title}</PageTitle>
      {welcome ? <Alert tone="success">{fmt(t.wishlist.welcome, { name: group.name })}</Alert> : null}

      <Card>
        <CardTitle icon="💘">{t.gifts.entryTitle}</CardTitle>
        <p className="mb-3 text-sm text-muted">
          {seen > 0 ? fmt(t.gifts.entryStats, { seen, likes }) : t.gifts.entryText}
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <LinkButton href={`/groups/${id}/swipe`} variant={seen > 0 ? "secondary" : "primary"}>
            {t.gifts.entryCta}
          </LinkButton>
          {seen > 0 ? (
            <LinkButton href={`/groups/${id}/swipe/results`} variant="secondary">
              {t.gifts.seeResults}
            </LinkButton>
          ) : null}
        </div>
      </Card>

      <Card>
        <CardTitle icon="🎁">{t.wishlist.items}</CardTitle>
        {(items ?? []).length === 0 ? (
          <p className="mb-4 text-sm text-muted">{t.wishlist.itemsEmpty}</p>
        ) : (
          <div className="mb-4">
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
          </div>
        )}
        <AddItemForm groupId={id} />
      </Card>

      <Card>
        <CardTitle icon="🧦">{t.wishlist.about}</CardTitle>
        <WishlistInfoForm groupId={id} defaults={info ?? { interests: null, sizes: null, dont_gift: null }} />
      </Card>

      <Card id="delivery" className="scroll-mt-20">
        <CardTitle icon="📦">{t.group.deliveryTitle}</CardTitle>
        <p className="mb-3 text-sm text-muted">{t.group.deliveryText}</p>
        <DeliveryForm groupId={id} defaults={delivery ?? { method: "in_person", details: null }} />
      </Card>
    </div>
  );
}
