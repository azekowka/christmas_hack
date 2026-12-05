import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/action-form";
import { LocalTime } from "@/components/client-ui";
import { Card, EmptyState, PageTitle } from "@/components/ui";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { describeNotification } from "@/lib/notifications/content";
import { markAllNotificationsRead } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).notifications.title };
}

const ICONS: Record<string, string> = {
  member_joined: "👋",
  draw_done: "🎲",
  draw_failed: "⚠️",
  new_message: "💬",
  recipient_changed: "🔄",
  recipient_left: "🚪",
  exchange_soon: "⏰",
  santa_revealed: "🎅",
  gift_bought: "🛍️",
  gift_received: "🎉",
  group_deleted: "🗑️",
  removed_from_group: "🚪",
  organizer_transferred: "👑",
  thanks_received: "💌",
  gift_sent: "📦",
  joint_gift_created: "🤝",
};

export default async function NotificationsPage() {
  const t = await getT();
  const { supabase } = await requireUser();
  const { data } = await supabase
    .from("notifications")
    .select("id, type, group_id, data, read_at, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  const items = data ?? [];
  const unread = items.some((n) => !n.read_at);

  return (
    <div>
      <PageTitle>{t.notifications.title}</PageTitle>
      <Card className="!p-2 sm:!p-3">
        {items.length === 0 ? (
          <EmptyState icon="🔔" title={t.notifications.empty} />
        ) : (
          <>
            {unread ? (
              <div className="flex justify-end p-2">
                <ActionButton action={markAllNotificationsRead} variant="ghost" size="sm">
                  ✓ {t.notifications.markAllRead}
                </ActionButton>
              </div>
            ) : null}
            <ul className="divide-y divide-pine-900/8">
              {items.map((n) => {
                const { text } = describeNotification(t, n);
                return (
                  <li key={n.id}>
                    <Link
                      href={`/notifications/${n.id}`}
                      prefetch={false}
                      className={
                        "flex items-start gap-3 rounded-xl px-3 py-3 transition-colors duration-150 hover:bg-pine-50 " +
                        (n.read_at ? "" : "bg-gold-100/40")
                      }
                    >
                      <span className="text-2xl" aria-hidden>
                        {ICONS[n.type] ?? "🔔"}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={"block break-words " + (n.read_at ? "" : "font-bold")}>{text}</span>
                        <span className="text-xs text-muted">
                          <LocalTime iso={n.created_at} withDate />
                        </span>
                      </span>
                      {!n.read_at ? <span className="mt-2 size-2.5 shrink-0 rounded-full bg-berry-500" aria-hidden /> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}
