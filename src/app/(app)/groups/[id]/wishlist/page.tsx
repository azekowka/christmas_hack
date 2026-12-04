import { Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/action-form";
import { Alert, Card, CardTitle, PageTitle } from "@/components/ui";
import { fmt } from "@/i18n";
import { getT } from "@/i18n/server";
import { getGroupContext } from "@/lib/groups";
import { deleteWishlistItem } from "../../actions";
import { WishlistItems } from "../wishlist-view";
import { AddItemForm, WishlistInfoForm } from "./forms";

export const metadata: Metadata = { title: "Мой вишлист" };

export default async function WishlistPage({ params, searchParams }: PageProps<"/groups/[id]/wishlist">) {
  const { id } = await params;
  const { welcome } = await searchParams;
  const t = await getT();
  const { group, user, supabase } = await getGroupContext(id);

  const [{ data: items }, { data: info }] = await Promise.all([
    supabase
      .from("wishlist_items")
      .select("id, title, comment, url")
      .eq("group_id", id)
      .eq("user_id", user.id)
      .order("position"),
    supabase.from("wishlists").select("interests, sizes, dont_gift").eq("group_id", id).eq("user_id", user.id).maybeSingle(),
  ]);

  return (
    <div className="space-y-4">
      <Link href={`/groups/${id}`} className="inline-block text-sm font-semibold text-pine-700 hover:text-pine-900">
        ← {group.name}
      </Link>
      <PageTitle subtitle={`🔒 ${t.wishlist.subtitle}`}>{t.wishlist.title}</PageTitle>
      {welcome ? <Alert tone="success">{fmt(t.wishlist.welcome, { name: group.name })}</Alert> : null}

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
    </div>
  );
}
