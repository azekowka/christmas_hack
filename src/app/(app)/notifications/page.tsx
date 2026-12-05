import {
  AlarmClock,
  Bell,
  CheckCheck,
  Crown,
  DoorOpen,
  Dices,
  Drama,
  Gift,
  HandCoins,
  Mail,
  MessageCircle,
  Package,
  PackageCheck,
  RefreshCw,
  ShoppingBag,
  Trash2,
  TriangleAlert,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/action-form";
import { LocalTime } from "@/components/client-ui";
import { EmptyState, PageTitle } from "@/components/ui";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { describeNotification } from "@/lib/notifications/content";
import { markAllNotificationsRead } from "./actions";
import "./mx-notif.css";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).notifications.title };
}

const ICONS: Record<string, LucideIcon> = {
  member_joined: UserPlus,
  draw_done: Dices,
  draw_failed: TriangleAlert,
  new_message: MessageCircle,
  recipient_changed: RefreshCw,
  recipient_left: DoorOpen,
  exchange_soon: AlarmClock,
  santa_revealed: Gift,
  gift_bought: ShoppingBag,
  gift_received: PackageCheck,
  group_deleted: Trash2,
  removed_from_group: DoorOpen,
  organizer_transferred: Crown,
  thanks_received: Mail,
  gift_sent: Package,
  joint_gift_created: HandCoins,
  grinch_open: Drama,
  grinch_turn: Drama,
  grinch_stolen: Drama,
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
      <div className="paper-shadow lay">
        <div className="mx-roll zigb">
          {items.length === 0 ? (
            <EmptyState icon={<Bell />} title={t.notifications.empty} />
          ) : (
            <>
              {unread ? (
                <div className="mx-roll-bar">
                  <ActionButton action={markAllNotificationsRead} variant="secondary" size="sm">
                    <CheckCheck className="size-4" />
                    {t.notifications.markAllRead}
                  </ActionButton>
                </div>
              ) : null}
              <ul className="mx-notes">
                {items.map((n) => {
                  const { text } = describeNotification(t, n);
                  const Icon = ICONS[n.type] ?? Bell;
                  return (
                    <li key={n.id}>
                      <Link
                        href={`/notifications/${n.id}`}
                        prefetch={false}
                        className={"mx-note" + (n.read_at ? "" : " mx-note--new")}
                      >
                        <span className="mx-note-icon" aria-hidden>
                          <Icon />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="mx-note-text">{text}</span>
                          <span className="mx-note-time">
                            <LocalTime iso={n.created_at} withDate />
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
