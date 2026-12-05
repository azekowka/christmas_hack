"use client";

import { ActionForm, PendingSubmit } from "@/components/action-form";
import { Input, Label9 } from "@/components/ui";
import { useT } from "@/i18n/client";
import { joinByCode } from "./actions";

export function JoinByCodeForm() {
  const { t } = useT();
  return (
    <ActionForm action={joinByCode}>
      <label htmlFor="code" className="mb-1.5 block">
        <Label9>{t.groups.joinByCode}</Label9>
      </label>
      <div className="flex gap-2">
        <Input
          id="code"
          name="code"
          placeholder={t.groups.codePlaceholder}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={20}
          required
          className="min-w-0 font-mono font-bold tracking-widest uppercase placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:normal-case"
        />
        <PendingSubmit variant="gold">{t.groups.join}</PendingSubmit>
      </div>
    </ActionForm>
  );
}
