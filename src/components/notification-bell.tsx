"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useT } from "@/i18n/client";
import { subscribeAsUser } from "@/lib/supabase/client";

/**
 * Unread counter with live updates. Any new notification (draw done, new
 * message, …) also refreshes the current page so it shows fresh state.
 */
export function NotificationBell({ userId, initialCount }: { userId: string; initialCount: number }) {
  const { t } = useT();
  const router = useRouter();
  const [count, setCount] = useState(initialCount);
  const [prevInitial, setPrevInitial] = useState(initialCount);

  // keep in sync when the server re-renders the header
  if (initialCount !== prevInitial) {
    setPrevInitial(initialCount);
    setCount(initialCount);
  }

  useEffect(
    () =>
      subscribeAsUser((supabase) =>
        supabase.channel(`notifications:${userId}`).on(
          "postgres_changes",
          { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
          async () => {
            const { count: unread } = await supabase
              .from("notifications")
              .select("id", { count: "exact", head: true })
              .is("read_at", null);
            setCount(unread ?? 0);
            router.refresh();
          },
        ),
      ),
    [userId, router],
  );

  return (
    <Link
      href="/notifications"
      aria-label={`${t.nav.notifications}${count ? ` (${count})` : ""}`}
      className="pressable relative inline-flex size-10 items-center justify-center rounded-full text-pine-900 hover:bg-white/50"
    >
      <Bell className="size-5" />
      {count > 0 ? (
        <span className="absolute -top-0.5 -right-0.5 flex min-w-5 items-center justify-center rounded-full bg-berry-500 px-1 text-[11px] font-extrabold text-white ring-2 ring-sky-top tabular-nums">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}
