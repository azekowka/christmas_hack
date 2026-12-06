"use client";

import { Ban, Plus, Sparkles } from "lucide-react";
import { useState, useTransition, type ReactNode } from "react";
import { ActionForm, PendingSubmit } from "@/components/action-form";
import { Alert, Button, Field, Input, Textarea } from "@/components/ui";
import { fmt } from "@/i18n";
import { giftsExtra } from "@/i18n/extra/gifts";
import { useT } from "@/i18n/client";
import type { ActionState } from "@/lib/errors";
import { formatMoney } from "@/lib/format";
import type { ProductPreview } from "@/lib/marketplace";
import { LetterSheet } from "./letter";
import { addWishlistItem, previewProductLink, saveWishlistInfo } from "../../actions";

export function AddItemForm({ groupId }: { groupId: string }) {
  return (
    <ActionForm action={addWishlistItem.bind(null, groupId)} resetOnSuccess className="space-y-3">
      {(state) => <ItemFields state={state} />}
    </ActionForm>
  );
}

function ItemFields({ state }: { state: ActionState }) {
  const { t, locale } = useT();
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [preview, setPreview] = useState<ProductPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fetching, startFetching] = useTransition();

  // the form resets itself after a successful add; our controlled fields must follow
  const [seenState, setSeenState] = useState(state);
  if (state !== seenState) {
    setSeenState(state);
    if (state.ok) {
      setUrl("");
      setTitle("");
      setPreview(null);
    }
  }

  function fetchPreview(link = url) {
    // a link, or a WB article number copied from the card
    if (!/^https?:\/\/|^\D{0,12}\d{6,12}$/i.test(link.trim()) || fetching) return;
    setError(null);
    startFetching(async () => {
      const res = await previewProductLink(link.trim());
      if (!res.preview) return setError(res.error ?? t.wishlist.previewFailed);
      if (res.url) setUrl(res.url);
      setPreview(res.preview);
      setTitle(res.preview.title);
    });
  }

  return (
    <>
      <Field label={t.wishlist.itemUrl} htmlFor="url" optionalLabel={t.common.optional} error={state.fieldErrors?.url} hint={t.wishlist.previewHint}>
        <div className="flex gap-2">
          <Input
            id="url"
            name="url"
            type="text"
            inputMode="url"
            autoComplete="off"
            placeholder={t.wishlist.itemUrlPlaceholder}
            maxLength={2000}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onPaste={(e) => fetchPreview(e.clipboardData.getData("text"))}
          />
          <Button type="button" variant="secondary" onClick={() => fetchPreview()} disabled={!url.trim() || fetching} className={fetching ? "animate-pulse" : undefined}>
            <Sparkles className="size-4" />
            {t.wishlist.previewFetch}
          </Button>
        </div>
      </Field>
      {error ? <Alert tone="warning">{error}</Alert> : null}
      {preview && (preview.imageUrl || preview.price) ? (
        <div className="flex items-center gap-3 rounded-2xl bg-pine-50 p-2">
          {preview.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- marketplace CDN, not worth an image loader
            <img src={preview.imageUrl} alt="" referrerPolicy="no-referrer" className="size-16 shrink-0 rounded-xl object-cover" />
          ) : null}
          <div className="min-w-0 flex-1 text-sm">
            {preview.price && preview.currency ? (
              <p className="font-bold">{fmt(t.wishlist.priceApprox, { price: formatMoney(preview.price, preview.currency, locale) })}</p>
            ) : null}
            <button type="button" className="text-xs font-semibold text-pine-700 hover:underline" onClick={() => setPreview(null)}>
              {t.wishlist.previewClear}
            </button>
          </div>
        </div>
      ) : null}
      <input type="hidden" name="image_url" value={preview?.imageUrl ?? ""} />
      <input type="hidden" name="price" value={preview?.price ?? ""} />
      <input type="hidden" name="currency" value={preview?.currency ?? ""} />
      <Field label={t.wishlist.itemTitle} htmlFor="title" error={state.fieldErrors?.title}>
        <Input id="title" name="title" placeholder={t.wishlist.itemTitlePlaceholder} maxLength={200} required value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field label={t.wishlist.itemComment} htmlFor="comment" optionalLabel={t.common.optional}>
        <Input id="comment" name="comment" placeholder={t.wishlist.itemCommentPlaceholder} maxLength={1000} />
      </Field>
      <PendingSubmit variant="secondary" className="w-full">
        <Plus className="size-4" />
        {t.wishlist.addItem}
      </PendingSubmit>
    </>
  );
}

export function WishlistInfoForm({
  groupId,
  defaults,
  signature,
  postmark,
}: {
  groupId: string;
  defaults: { interests: string | null; sizes: string | null; dont_gift: string | null };
  signature: string;
  postmark?: ReactNode;
}) {
  const { t, locale } = useT();
  const x = giftsExtra[locale];
  return (
    <LetterSheet postmark={postmark} rotate={-0.6}>
      <ActionForm action={saveWishlistInfo.bind(null, groupId)}>
        <p>{x.letterPs}</p>
        <label htmlFor="interests" className="wl-label">
          {t.wishlist.interests}
        </label>
        <Textarea id="interests" name="interests" defaultValue={defaults.interests ?? ""} placeholder={t.wishlist.interestsPlaceholder} maxLength={1000} rows={2} className="wl-write" />
        <label htmlFor="sizes" className="wl-label">
          {t.wishlist.sizes}
        </label>
        <Input id="sizes" name="sizes" defaultValue={defaults.sizes ?? ""} placeholder={t.wishlist.sizesPlaceholder} maxLength={300} className="wl-write" style={{ height: 32 }} />
        <label htmlFor="dont_gift" className="wl-label wl-no">
          <Ban className="mr-1.5 inline size-4 -translate-y-px" aria-hidden />
          {t.wishlist.dontGift}
        </label>
        <Textarea id="dont_gift" name="dont_gift" defaultValue={defaults.dont_gift ?? ""} placeholder={t.wishlist.dontGiftPlaceholder} maxLength={1000} rows={2} className="wl-write" />
        <p className="wl-sig">{signature}</p>
        <div className="pt-3">
          <PendingSubmit className="w-full">{t.common.save}</PendingSubmit>
        </div>
      </ActionForm>
    </LetterSheet>
  );
}
