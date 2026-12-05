"use client";

import { Search } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { Avatar, Badge, Input } from "@/components/ui";
import { fmt } from "@/i18n";
import { useT } from "@/i18n/client";

export type MemberRow = {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  team: string | null;
  isMe: boolean;
  isOrganizer: boolean;
  /** organizer-only before the draw: has this member filled in a wishlist */
  wishlist: boolean | null;
};

const COLLAPSED = 12;

/** Member list that stays usable at 50–500 people: search by name or department, collapsed by default. */
export function MemberList({ members }: { members: MemberRow[] }) {
  const { t } = useT();
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const q = useDeferredValue(query.trim().toLowerCase());
  const large = members.length > COLLAPSED;

  const filtered = q
    ? members.filter((m) => m.display_name.toLowerCase().includes(q) || m.team?.toLowerCase().includes(q))
    : members;
  const visible = expanded || q ? filtered : filtered.slice(0, COLLAPSED);

  return (
    <>
      {large ? (
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.common.search}
            aria-label={t.common.search}
            className="pl-10"
          />
        </div>
      ) : null}
      <ul className="divide-y divide-pine-900/8">
        {visible.map((m) => (
          <li key={m.user_id} className="flex items-center gap-3 py-2.5">
            <Avatar name={m.display_name} url={m.avatar_url} size={36} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">
                {m.display_name}
                {m.isMe ? <span className="font-normal text-muted"> ({t.common.you})</span> : null}
              </span>
              {m.team ? <span className="block truncate text-xs text-muted">{m.team}</span> : null}
            </span>
            {m.isOrganizer ? <Badge tone="gold">👑</Badge> : null}
            {m.wishlist === true ? <Badge>✓ {t.group.wishlistFilled}</Badge> : null}
            {m.wishlist === false ? <Badge tone="gray">{t.group.wishlistEmpty}</Badge> : null}
          </li>
        ))}
      </ul>
      {q && filtered.length === 0 ? <p className="py-3 text-center text-sm text-muted">{t.common.nothingFound}</p> : null}
      {large && !expanded && !q ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="pressable mt-2 w-full rounded-xl py-2 text-sm font-semibold text-pine-700 hover:bg-pine-50"
        >
          {fmt(t.common.showAll, { count: members.length })}
        </button>
      ) : null}
    </>
  );
}
