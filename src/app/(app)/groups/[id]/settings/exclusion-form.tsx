"use client";

import { Ban } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { ActionForm, PendingSubmit } from "@/components/action-form";
import { Avatar, Input } from "@/components/ui";
import { useT } from "@/i18n/client";
import { addExclusion } from "../../actions";

export function ExclusionForm({
  groupId,
  members,
}: {
  groupId: string;
  members: { user_id: string; display_name: string; avatar_url: string | null; team: string | null }[];
}) {
  const { t } = useT();
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query.trim().toLowerCase());
  const matches = (m: (typeof members)[number]) =>
    !q || m.display_name.toLowerCase().includes(q) || Boolean(m.team?.toLowerCase().includes(q));
  return (
    <ActionForm action={addExclusion.bind(null, groupId)} resetOnSuccess showSuccess={false} className="space-y-3">
      <fieldset>
        <legend className="mb-2 text-sm font-bold">{t.settings.selectAtLeastTwo}</legend>
        {members.length > 12 ? (
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.common.search}
            aria-label={t.common.search}
            className="mb-2"
          />
        ) : null}
        {/* filtered-out rows are hidden, not removed, so their checkboxes still submit */}
        <div className="grid max-h-[28rem] gap-2 overflow-y-auto overscroll-contain sm:grid-cols-2">
          {members.map((m) => (
            <label
              key={m.user_id}
              hidden={!matches(m)}
              className="flex cursor-pointer items-center gap-3 rounded-md bg-paper p-2.5 ring-1 ring-pine-900/25 transition-[background-color,box-shadow] duration-150 has-[:checked]:bg-berry-50 has-[:checked]:ring-2 has-[:checked]:ring-berry-500"
            >
              <input type="checkbox" name="members" value={m.user_id} className="size-5 accent-berry-500" />
              <Avatar name={m.display_name} url={m.avatar_url} size={30} />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{m.display_name}</span>
                {m.team ? <span className="block truncate text-xs text-muted">{m.team}</span> : null}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <PendingSubmit variant="secondary" className="w-full">
        <Ban className="size-4" />
        {t.settings.addExclusion}
      </PendingSubmit>
    </ActionForm>
  );
}
