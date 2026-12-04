"use client";

import { HandCoins, Plus } from "lucide-react";
import { ActionForm, PendingSubmit } from "@/components/action-form";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { useT } from "@/i18n/client";
import { contribute, createPool } from "../../pool-actions";

export function CreatePoolForm({
  groupId,
  currency,
  members,
}: {
  groupId: string;
  currency: string;
  members: { user_id: string; display_name: string }[];
}) {
  const { t } = useT();
  return (
    <ActionForm action={createPool.bind(null, groupId)} resetOnSuccess className="space-y-3">
      {(state) => (
        <>
          <Field label={t.pools.name} htmlFor="pool-title" error={state.fieldErrors?.title}>
            <Input id="pool-title" name="title" placeholder={t.pools.namePlaceholder} maxLength={120} required />
          </Field>
          <Field label={t.pools.forWhom} htmlFor="for_user_id" hint={t.pools.forHint}>
            <Select id="for_user_id" name="for_user_id" defaultValue="">
              <option value="">{t.pools.forNobody}</option>
              {members.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.display_name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label={`${t.pools.target}, ${currency}`}
              htmlFor="target_amount"
              optionalLabel={t.common.optional}
              error={state.fieldErrors?.target_amount}
            >
              <Input id="target_amount" name="target_amount" type="number" inputMode="numeric" min={1} max={100000000} />
            </Field>
            <Field label={t.pools.url} htmlFor="pool-url" optionalLabel={t.common.optional} error={state.fieldErrors?.url}>
              <Input id="pool-url" name="url" type="url" inputMode="url" placeholder="https://…" maxLength={2000} />
            </Field>
          </div>
          <Field label={t.pools.description} htmlFor="pool-description" optionalLabel={t.common.optional}>
            <Textarea
              id="pool-description"
              name="description"
              placeholder={t.pools.descriptionPlaceholder}
              maxLength={1000}
              rows={2}
            />
          </Field>
          <PendingSubmit className="w-full">
            <Plus className="size-4" />
            {t.pools.create}
          </PendingSubmit>
        </>
      )}
    </ActionForm>
  );
}

export function ContributeForm({
  groupId,
  giftId,
  currency,
  amount,
}: {
  groupId: string;
  giftId: string;
  currency: string;
  amount: number | null;
}) {
  const { t } = useT();
  return (
    <ActionForm action={contribute.bind(null, groupId, giftId)} showSuccess={false}>
      <div className="flex items-end gap-2">
        <Field label={`${t.pools.myShare}, ${currency}`} htmlFor={`amount-${giftId}`}>
          <Input
            id={`amount-${giftId}`}
            name="amount"
            type="number"
            inputMode="numeric"
            min={1}
            max={100000000}
            defaultValue={amount ?? undefined}
            required
            className="w-36"
          />
        </Field>
        <PendingSubmit variant={amount ? "secondary" : "primary"}>
          <HandCoins className="size-4" />
          {amount ? t.pools.change : t.pools.pledge}
        </PendingSubmit>
      </div>
    </ActionForm>
  );
}
