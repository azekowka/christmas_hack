"use client";

import { Gift } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ActionForm, PendingSubmit } from "@/components/action-form";
import { Field, Input } from "@/components/ui";
import { useT } from "@/i18n/client";
import { subscribeAsUser } from "@/lib/supabase/client";
import { grinchAddGift } from "../../actions";

/** Re-renders the page whenever anyone moves (the game row changes on every move). */
export function GrinchLive({ groupId }: { groupId: string }) {
  const router = useRouter();
  useEffect(
    () =>
      subscribeAsUser((supabase) =>
        supabase
          .channel(`grinch:${groupId}`)
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "grinch_games", filter: `group_id=eq.${groupId}` },
            () => router.refresh(),
          ),
      ),
    [groupId, router],
  );
  return null;
}

export function GrinchGiftForm({ groupId }: { groupId: string }) {
  const { t } = useT();
  return (
    <ActionForm action={grinchAddGift.bind(null, groupId)} className="space-y-3" showSuccess={false}>
      <Field label={t.grinch.giftTitle} htmlFor="title">
        <Input id="title" name="title" placeholder={t.grinch.giftTitlePlaceholder} maxLength={120} required />
      </Field>
      <Field label={t.grinch.wrapping} htmlFor="wrapping" hint={t.grinch.wrappingHint}>
        <Input id="wrapping" name="wrapping" placeholder={t.grinch.wrappingPlaceholder} maxLength={80} required />
      </Field>
      <PendingSubmit className="w-full">
        <Gift className="size-4" />
        {t.grinch.saveGift}
      </PendingSubmit>
    </ActionForm>
  );
}
