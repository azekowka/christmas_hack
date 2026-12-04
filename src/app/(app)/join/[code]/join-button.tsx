"use client";

import { ActionForm, PendingSubmit } from "@/components/action-form";
import { useT } from "@/i18n/client";
import { joinByCode } from "../../groups/actions";

export function JoinButton({ code }: { code: string }) {
  const { t } = useT();
  return (
    <ActionForm action={joinByCode}>
      <input type="hidden" name="code" value={code} />
      <PendingSubmit size="lg" className="w-full">
        🎁 {t.join.joinButton}
      </PendingSubmit>
    </ActionForm>
  );
}
