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
      className="pressable relative inline-flex size-10 items-center justify-center rounded-full bg-paper text-pine-950 shadow-[0_0_0_2px_rgb(35_23_14/0.15),0_2px_3px_rgb(60_35_10/0.25)] hover:bg-white"
    >
      <Bell className="size-5" />
      {count > 0 ? (
        <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 rotate-6 items-center justify-center rounded-full bg-berry-500 px-1 font-mono text-[11px] font-bold text-white ring-2 ring-card tabular-nums">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}
