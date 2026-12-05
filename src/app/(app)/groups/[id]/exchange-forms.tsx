"use client";

import { Camera, Mail, Send, Trash2 } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { ActionForm, PendingSubmit } from "@/components/action-form";
import { Alert, Button, Field, Select, Textarea } from "@/components/ui";
import { useT } from "@/i18n/client";
import { toWebp } from "@/lib/image";
import { createClient } from "@/lib/supabase/client";
import { markGiftSent, saveDelivery, saveThanks } from "../exchange-actions";

/**
 * Recipient → Santa: a note and a photo of the gift. The photo is re-encoded
 * in the browser (EXIF/GPS gone) and uploaded straight into the pair's
 * private folder; the form then only sends its path.
 */
export function ThanksForm({
  groupId,
  folder,
  defaults,
}: {
  groupId: string;
  folder: string;
  defaults: { message: string | null; photoPath: string | null; photoUrl: string | null };
}) {
  const { t } = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState({ path: defaults.photoPath, url: defaults.photoUrl });
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, startUpload] = useTransition();

  function onFile(file: File | undefined) {
    if (!file) return;
    setUploadError(null);
    startUpload(async () => {
      try {
        const blob = await toWebp(file, { size: 1280 });
        const path = `${folder}/${crypto.randomUUID()}.webp`;
        const { error } = await createClient()
          .storage.from("gift-photos")
          .upload(path, blob, { contentType: "image/webp", upsert: false });
        if (error) throw error;
        setPhoto({ path, url: URL.createObjectURL(blob) });
      } catch {
        setUploadError(t.errors.photo_upload);
      } finally {
        if (inputRef.current) inputRef.current.value = "";
      }
    });
  }

  return (
    <ActionForm action={saveThanks.bind(null, groupId)} className="space-y-4">
      <Field label={t.thanks.message} htmlFor="message" optionalLabel={t.common.optional}>
        <Textarea
          id="message"
          name="message"
          defaultValue={defaults.message ?? ""}
          placeholder={t.thanks.messagePlaceholder}
          maxLength={1000}
          rows={3}
        />
      </Field>

      <div className="space-y-2">
        <p className="text-sm font-semibold text-pine-900">{t.thanks.photo}</p>
        <input type="hidden" name="photo_path" value={photo.path ?? ""} />
        {photo.url ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed / local object URL
          <img
            key={photo.url}
            src={photo.url}
            alt={t.thanks.photo}
            className="photo-in max-h-80 w-full rounded-sm bg-white object-contain p-2 shadow-[0_3px_6px_rgb(60_35_10/0.35)]"
          />
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" disabled={uploading} onClick={() => inputRef.current?.click()}>
            <Camera className="size-4" />
            {uploading ? t.thanks.uploading : photo.url ? t.thanks.changePhoto : t.thanks.addPhoto}
          </Button>
          {photo.url && !uploading ? (
            <Button type="button" variant="ghost" size="sm" onClick={() => setPhoto({ path: null, url: null })}>
              <Trash2 className="size-4" />
              {t.thanks.removePhoto}
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-muted">{t.thanks.photoHint}</p>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label={t.thanks.addPhoto}
          onChange={(e) => onFile(e.target.files?.[0])}
        />
        {uploadError ? <Alert tone="error">{uploadError}</Alert> : null}
      </div>

      <PendingSubmit className="w-full" disabled={uploading}>
        <Mail className="size-4" />
        {t.thanks.submit}
      </PendingSubmit>
    </ActionForm>
  );
}

const METHODS = ["in_person", "office", "pickup_point", "address"] as const;
export type DeliveryMethod = (typeof METHODS)[number];

/** Recipient: how to get the gift to me (only my Santa sees it). */
export function DeliveryForm({
  groupId,
  defaults,
}: {
  groupId: string;
  defaults: { method: DeliveryMethod; details: string | null };
}) {
  const { t } = useT();
  return (
    <ActionForm action={saveDelivery.bind(null, groupId)} className="space-y-3">
      <Field label={t.delivery.method} htmlFor="method">
        <Select id="method" name="method" defaultValue={defaults.method}>
          {METHODS.map((m) => (
            <option key={m} value={m}>
              {t.delivery.methods[m]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t.delivery.details} htmlFor="details" optionalLabel={t.common.optional} hint={t.delivery.privacy}>
        <Textarea
          id="details"
          name="details"
          defaultValue={defaults.details ?? ""}
          placeholder={t.delivery.detailsPlaceholder}
          maxLength={500}
          rows={2}
        />
      </Field>
      <PendingSubmit variant="secondary" className="w-full">
        {t.common.save}
      </PendingSubmit>
    </ActionForm>
  );
}

/** Santa: "it's on its way / left at the reception" — goes to the recipient without a name. */
export function SendGiftForm({ groupId }: { groupId: string }) {
  const { t } = useT();
  return (
    <ActionForm action={markGiftSent.bind(null, groupId)} className="space-y-3" showSuccess={false}>
      <Field label={t.recipient.note} htmlFor="note" optionalLabel={t.common.optional}>
        <Textarea id="note" name="note" placeholder={t.recipient.notePlaceholder} maxLength={500} rows={2} />
      </Field>
      <PendingSubmit variant="secondary" className="w-full">
        <Send className="size-4" />
        {t.recipient.markSent}
      </PendingSubmit>
    </ActionForm>
  );
}
