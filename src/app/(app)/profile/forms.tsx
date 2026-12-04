"use client";

import { Camera, Trash2 } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { ActionForm, PendingSubmit } from "@/components/action-form";
import { Alert, Avatar, Button, Field, Input } from "@/components/ui";
import { useT } from "@/i18n/client";
import { createClient } from "@/lib/supabase/client";
import { deleteAccount, removeAvatar, setAvatar, updateProfile } from "./actions";

export function ProfileForm({ name, emailNotifications }: { name: string; emailNotifications: boolean }) {
  const { t } = useT();
  return (
    <ActionForm action={updateProfile} className="space-y-4">
      {(state) => (
        <>
          <Field label={t.profile.name} htmlFor="display_name" hint={t.auth.nameHint} error={state.fieldErrors?.display_name}>
            <Input id="display_name" name="display_name" defaultValue={name} maxLength={60} required autoComplete="name" />
          </Field>
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-white p-3 ring-1 ring-pine-900/10">
            <input
              type="checkbox"
              name="email_notifications"
              defaultChecked={emailNotifications}
              className="mt-0.5 size-5 shrink-0 accent-pine-600"
            />
            <span>
              <span className="block font-bold">{t.profile.emailNotifications}</span>
              <span className="text-sm text-muted">{t.profile.emailNotificationsHint}</span>
            </span>
          </label>
          <PendingSubmit className="w-full">{t.common.save}</PendingSubmit>
        </>
      )}
    </ActionForm>
  );
}

/** Square-crops and resizes an image to 256×256 WebP in the browser (also strips EXIF/GPS data). */
async function resizeToWebp(file: File, size = 256): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
  if (!blob || blob.type !== "image/webp") throw new Error("webp");
  return blob;
}

export function AvatarUploader({ userId, name, url }: { userId: string; name: string; url: string | null }) {
  const { t } = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    startTransition(async () => {
      try {
        const blob = await resizeToWebp(file);
        const path = `${userId}/${crypto.randomUUID()}.webp`;
        const { error: uploadError } = await createClient()
          .storage.from("avatars")
          .upload(path, blob, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
        if (uploadError) throw uploadError;
        const res = await setAvatar(path);
        if (res.error) setError(res.error);
      } catch {
        setError(t.errors.avatar_upload);
      } finally {
        if (inputRef.current) inputRef.current.value = "";
      }
    });
  }

  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center">
      <Avatar name={name} url={url} size={88} />
      <div className="flex flex-col items-center gap-2 sm:items-start">
        <div className="flex flex-wrap justify-center gap-2">
          <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={() => inputRef.current?.click()}>
            <Camera className="size-4" />
            {pending ? t.common.loading : t.profile.changeAvatar}
          </Button>
          {url ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() => startTransition(async () => void (await removeAvatar()))}
            >
              <Trash2 className="size-4" />
              {t.profile.removeAvatar}
            </Button>
          ) : null}
        </div>
        <p className="text-center text-xs text-muted sm:text-left">{t.profile.avatarHint}</p>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label={t.profile.changeAvatar}
          onChange={(e) => onFile(e.target.files?.[0])}
        />
      </div>
      {error ? <Alert tone="error">{error}</Alert> : null}
    </div>
  );
}

export function DeleteAccountForm() {
  const { t } = useT();
  const [value, setValue] = useState("");
  const matches = value.trim().toUpperCase() === t.profile.deleteConfirmWord;
  return (
    <ActionForm action={deleteAccount} className="space-y-3">
      <Field label={t.profile.deleteConfirmLabel} htmlFor="confirm">
        <Input
          id="confirm"
          name="confirm"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoComplete="off"
          placeholder={t.profile.deleteConfirmWord}
        />
      </Field>
      <PendingSubmit variant="danger" className="w-full" disabled={!matches}>
        <Trash2 className="size-4" />
        {t.profile.deleteButton}
      </PendingSubmit>
    </ActionForm>
  );
}
