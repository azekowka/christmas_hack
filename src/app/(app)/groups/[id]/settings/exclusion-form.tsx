"use client";

import { ActionForm, PendingSubmit } from "@/components/action-form";
import { Avatar } from "@/components/ui";
import { useT } from "@/i18n/client";
import { addExclusion } from "../../actions";

export function ExclusionForm({
  groupId,
  members,
}: {
  groupId: string;
  members: { user_id: string; display_name: string; avatar_url: string | null }[];
}) {
  const { t } = useT();
  return (
    <ActionForm action={addExclusion.bind(null, groupId)} resetOnSuccess showSuccess={false} className="space-y-3">
      <fieldset>
        <legend className="mb-2 text-sm font-bold">{t.settings.selectAtLeastTwo}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {members.map((m) => (
            <label
              key={m.user_id}
              className="flex cursor-pointer items-center gap-3 rounded-2xl bg-white p-2.5 ring-1 ring-pine-900/10 transition-[background-color,box-shadow] duration-150 has-[:checked]:bg-berry-50 has-[:checked]:ring-2 has-[:checked]:ring-berry-500"
            >
              <input type="checkbox" name="members" value={m.user_id} className="size-5 accent-berry-500" />
              <Avatar name={m.display_name} url={m.avatar_url} size={30} />
              <span className="truncate font-semibold">{m.display_name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <PendingSubmit variant="secondary" className="w-full">
        🚫 {t.settings.addExclusion}
      </PendingSubmit>
    </ActionForm>
  );
}
