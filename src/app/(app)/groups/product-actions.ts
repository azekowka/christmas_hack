"use server";

import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import type { ActionState } from "@/lib/errors";
import { getMyExchange } from "@/lib/groups";
import { fromProductRow } from "@/lib/products/store";
import { convertPrice } from "@/lib/products/view";
import { MARKETPLACE_NAME } from "@/lib/products/links";
import { assertUuid, fail, refreshGroup } from "./action-utils";

const KEY = /^(wb|ozon):\d{1,20}$/;

async function loadProduct(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], key: string) {
  const { data } = await supabase
    .from("marketplace_products")
    .select("key, marketplace, external_id, title, brand, price, old_price, currency, rating, reviews, image_url, url, updated_at")
    .eq("key", key)
    .maybeSingle();
  return data ? fromProductRow(data) : null;
}

/** A found product goes into my own wishlist with its photo, price and link. */
export async function addProductToWishlist(groupId: string, productKey: string): Promise<ActionState> {
  assertUuid(groupId);
  const t = await getT();
  if (typeof productKey !== "string" || !KEY.test(productKey)) return { error: t.errors.validation };
  const { user, supabase } = await requireUser();

  const [product, { data: group }, { data: items, error: itemsError }] = await Promise.all([
    loadProduct(supabase, productKey),
    supabase.from("groups").select("currency").eq("id", groupId).maybeSingle(),
    supabase.from("wishlist_items").select("url").eq("group_id", groupId).eq("user_id", user.id),
  ]);
  if (itemsError) return fail(itemsError);
  if (!product || !group) return { error: t.errors.validation };
  if (items?.some((i) => i.url === product.url)) return { ok: true, message: t.gifts.inWishlist };
  if ((items?.length ?? 0) >= 30) return { error: t.errors.rate_limited };

  // wishlist prices are tenge or roubles: tenge groups get a converted price, everyone else the shop's
  const currency = group.currency === "KZT" ? "KZT" : product.currency;
  const { error } = await supabase.from("wishlist_items").insert({
    group_id: groupId,
    user_id: user.id,
    position: items?.length ?? 0,
    title: product.title.slice(0, 200),
    comment: [MARKETPLACE_NAME[product.marketplace], product.brand].filter(Boolean).join(" · ").slice(0, 1000) || null,
    url: product.url,
    image_url: product.imageUrl,
    price: convertPrice(product.price, product.currency, currency),
    currency: product.price ? currency : null,
  });
  if (error) return fail(error);
  refreshGroup(groupId);
  return { ok: true, message: t.gifts.addedToWishlist };
}

/** Set a product aside for my recipient (or take it back). Only I ever see the list. */
export async function setProductSaved(groupId: string, productKey: string, saved: boolean): Promise<ActionState> {
  assertUuid(groupId);
  const t = await getT();
  if (typeof productKey !== "string" || !KEY.test(productKey)) return { error: t.errors.validation };
  const { user, supabase } = await requireUser();
  const exchange = await getMyExchange(groupId);
  const receiverId = exchange.as_santa?.receiver_id;
  if (!receiverId) return { error: t.errors.no_assignment };

  const { error } = saved
    ? await supabase
        .from("santa_product_saves")
        .insert({ group_id: groupId, giver_id: user.id, receiver_id: receiverId, product_key: productKey })
    : await supabase
        .from("santa_product_saves")
        .delete()
        .eq("group_id", groupId)
        .eq("giver_id", user.id)
        .eq("product_key", productKey);
  // already saved (a double tap): nothing to do
  if (error && error.code !== "23505") return fail(error);
  refreshGroup(groupId);
  return { ok: true };
}
