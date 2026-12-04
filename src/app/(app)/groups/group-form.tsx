"use client";

import { ActionForm, PendingSubmit } from "@/components/action-form";
import { TimezoneInput } from "@/components/client-ui";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { useT } from "@/i18n/client";
import type { ActionState } from "@/lib/errors";

export type GroupFormDefaults = {
  name?: string;
  description?: string | null;
  budget?: number;
  currency?: string;
  drawAtLocal: string;
  exchangeDate: string;
  timezone?: string;
};

export function GroupForm({
  action,
  defaults,
  mode,
  drawLocked = false,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  defaults: GroupFormDefaults;
  mode: "create" | "edit";
  drawLocked?: boolean;
}) {
  const { t } = useT();
  return (
    <ActionForm action={action} className="space-y-4">
      {(state) => (
        <>
          <Field label={t.groupForm.name} htmlFor="name" error={state.fieldErrors?.name}>
            <Input
              id="name"
              name="name"
              defaultValue={defaults.name}
              placeholder={t.groupForm.namePlaceholder}
              maxLength={80}
              required
            />
          </Field>
          <Field label={t.groupForm.description} htmlFor="description" optionalLabel={t.common.optional}>
            <Textarea
              id="description"
              name="description"
              defaultValue={defaults.description ?? ""}
              placeholder={t.groupForm.descriptionPlaceholder}
              maxLength={1000}
              rows={3}
            />
          </Field>
          <div className="grid grid-cols-[1fr_auto] gap-3">
            <Field label={t.groupForm.budget} htmlFor="budget" error={state.fieldErrors?.budget}>
              <Input
                id="budget"
                name="budget"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                defaultValue={defaults.budget ?? 5000}
                required
              />
            </Field>
            <Field label={t.groupForm.currency} htmlFor="currency">
              <Select id="currency" name="currency" defaultValue={defaults.currency ?? "KZT"} className="w-28">
                <option value="KZT">₸ KZT</option>
                <option value="RUB">₽ RUB</option>
                <option value="USD">$ USD</option>
                <option value="EUR">€ EUR</option>
              </Select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={t.groupForm.drawAt}
              htmlFor="draw_at_local"
              hint={drawLocked ? t.groupForm.drawAtLocked : t.groupForm.drawAtHint}
              error={state.fieldErrors?.draw_at_local}
            >
              <Input
                id="draw_at_local"
                name="draw_at_local"
                type="datetime-local"
                defaultValue={defaults.drawAtLocal}
                disabled={drawLocked}
                required={!drawLocked}
              />
            </Field>
            <Field label={t.groupForm.exchangeDate} htmlFor="exchange_date" error={state.fieldErrors?.exchange_date}>
              <Input id="exchange_date" name="exchange_date" type="date" defaultValue={defaults.exchangeDate} required />
            </Field>
          </div>
          {mode === "create" ? <TimezoneInput /> : null}
          <PendingSubmit size="lg" className="w-full">
            {mode === "create" ? t.groupForm.submitCreate : t.groupForm.submitSave}
          </PendingSubmit>
        </>
      )}
    </ActionForm>
  );
}
