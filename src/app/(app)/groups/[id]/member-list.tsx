"use client";

import { Check, Crown, Minus, Search } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { Avatar, Input } from "@/components/ui";
import { fmt } from "@/i18n";
import { useT } from "@/i18n/client";
import "../groups.css";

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
      <ul className="gp-roster">
        {visible.map((m) => (
          <li key={m.user_id} className="gp-mem">
            <span className="gp-mem-gi">
              <Avatar name={m.display_name} url={m.avatar_url} size={44} />
              {m.isOrganizer ? (
                <span className="gp-crown" title={t.common.organizer}>
                  <Crown aria-hidden />
                  <span className="sr-only">{t.common.organizer}</span>
                </span>
              ) : null}
              {m.wishlist !== null ? (
                <span className={m.wishlist ? "gp-dot" : "gp-dot gp-dot-empty"}>
                  {m.wishlist ? <Check aria-hidden /> : <Minus aria-hidden />}
                  <span className="sr-only">{m.wishlist ? t.group.wishlistFilled : t.group.wishlistEmpty}</span>
                </span>
              ) : null}
            </span>
            <span className="gp-mem-n">
              {m.display_name}
            </span>
            {m.isMe ? <span className="font-mono text-[10px] text-muted">({t.common.you})</span> : null}
            {m.team ? <span className="max-w-full truncate px-1 font-mono text-[10px] text-muted">{m.team}</span> : null}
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
