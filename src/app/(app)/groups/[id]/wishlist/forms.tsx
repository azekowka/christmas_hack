"use client";

import { Plus } from "lucide-react";
import { ActionForm, PendingSubmit } from "@/components/action-form";
import { Field, Input, Textarea } from "@/components/ui";
import { useT } from "@/i18n/client";
import { addWishlistItem, saveWishlistInfo } from "../../actions";

export function AddItemForm({ groupId }: { groupId: string }) {
  const { t } = useT();
  return (
    <ActionForm action={addWishlistItem.bind(null, groupId)} resetOnSuccess className="space-y-3">
      {(state) => (
        <>
          <Field label={t.wishlist.itemTitle} htmlFor="title" error={state.fieldErrors?.title}>
            <Input id="title" name="title" placeholder={t.wishlist.itemTitlePlaceholder} maxLength={200} required />
          </Field>
          <Field label={t.wishlist.itemComment} htmlFor="comment" optionalLabel={t.common.optional}>
            <Input id="comment" name="comment" placeholder={t.wishlist.itemCommentPlaceholder} maxLength={1000} />
          </Field>
          <Field label={t.wishlist.itemUrl} htmlFor="url" optionalLabel={t.common.optional} error={state.fieldErrors?.url}>
            <Input id="url" name="url" type="url" inputMode="url" placeholder={t.wishlist.itemUrlPlaceholder} maxLength={2000} />
          </Field>
          <PendingSubmit variant="secondary" className="w-full">
            <Plus className="size-4" />
            {t.wishlist.addItem}
          </PendingSubmit>
        </>
      )}
    </ActionForm>
  );
}

export function WishlistInfoForm({
  groupId,
  defaults,
}: {
  groupId: string;
  defaults: { interests: string | null; sizes: string | null; dont_gift: string | null };
}) {
  const { t } = useT();
  return (
    <ActionForm action={saveWishlistInfo.bind(null, groupId)} className="space-y-3">
      <Field label={t.wishlist.interests} htmlFor="interests" optionalLabel={t.common.optional}>
        <Textarea id="interests" name="interests" defaultValue={defaults.interests ?? ""} placeholder={t.wishlist.interestsPlaceholder} maxLength={1000} rows={2} />
      </Field>
      <Field label={t.wishlist.sizes} htmlFor="sizes" optionalLabel={t.common.optional}>
        <Input id="sizes" name="sizes" defaultValue={defaults.sizes ?? ""} placeholder={t.wishlist.sizesPlaceholder} maxLength={300} />
      </Field>
      <Field label={`🚫 ${t.wishlist.dontGift}`} htmlFor="dont_gift" optionalLabel={t.common.optional}>
        <Textarea id="dont_gift" name="dont_gift" defaultValue={defaults.dont_gift ?? ""} placeholder={t.wishlist.dontGiftPlaceholder} maxLength={1000} rows={2} />
      </Field>
      <PendingSubmit className="w-full">{t.common.save}</PendingSubmit>
    </ActionForm>
  );
}
