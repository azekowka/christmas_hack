import { fmt, type Dictionary } from "@/i18n";

export type NotificationRow = {
  id: string;
  type: string;
  group_id: string | null;
  data: unknown;
  read_at: string | null;
  created_at: string;
};

type Data = {
  group_name?: string;
  name?: string;
  chat?: "santa" | "recipient";
  days?: number;
  not_bought?: boolean;
  reason?: string;
  count?: number;
  gift?: string;
  title?: string;
};

/** Text + link for a notification, shared by the in-app list and e-mails. */
export function describeNotification(
  t: Dictionary,
  n: Pick<NotificationRow, "type" | "group_id" | "data">,
): { text: string; href: string } {
  const d = (n.data ?? {}) as Data;
  const vars = { group: d.group_name ?? "", name: d.name ?? "", title: d.title ?? "" };
  const types = t.notifications.types;
  const groupHref = n.group_id ? `/groups/${n.group_id}` : "/groups";

  switch (n.type) {
    case "member_joined":
      return { text: fmt(types.member_joined, vars), href: groupHref };
    case "draw_done":
      return { text: fmt(types.draw_done, vars), href: groupHref };
    case "draw_failed": {
      const reason =
        (t.errors as Record<string, string>)[d.reason ?? ""] ?? t.errors.draw_failed;
      return { text: fmt(types.draw_failed, { ...vars, reason }), href: groupHref };
    }
    case "new_message": {
      const text =
        d.chat === "santa"
          ? fmt(types.new_message_santa, vars)
          : fmt(types.new_message_recipient, vars);
      const suffix = d.count && d.count > 1 ? ` (${d.count})` : "";
      return { text: text + suffix, href: `${groupHref}/chat/${d.chat ?? "santa"}` };
    }
    case "recipient_changed":
      return { text: fmt(types.recipient_changed, vars), href: `${groupHref}/recipient` };
    case "recipient_left":
      return { text: fmt(types.recipient_left, vars), href: groupHref };
    case "exchange_soon": {
      const key = `exchange_soon_${d.days ?? 1}` as keyof typeof types;
      let text = fmt(types[key] ?? types.exchange_soon_1, vars);
      if (d.not_bought && (d.days ?? 0) > 0) text += ` ${types.exchange_not_bought}`;
      return { text, href: groupHref };
    }
    case "santa_revealed":
      return { text: fmt(types.santa_revealed, vars), href: groupHref };
    case "gift_bought":
      return { text: fmt(types.gift_bought, vars), href: groupHref };
    case "gift_received":
      return { text: fmt(types.gift_received, vars), href: `${groupHref}/recipient` };
    case "group_deleted":
      return { text: fmt(types.group_deleted, vars), href: "/groups" };
    case "removed_from_group":
      return { text: fmt(types.removed_from_group, vars), href: "/groups" };
    case "thanks_received":
      return { text: fmt(types.thanks_received, vars), href: `${groupHref}/recipient` };
    case "gift_sent":
      return { text: fmt(types.gift_sent, vars), href: groupHref };
    case "joint_gift_created":
      return { text: fmt(types.joint_gift_created, vars), href: `${groupHref}/pools` };
    case "organizer_transferred":
      return { text: fmt(types.organizer_transferred, vars), href: groupHref };
    case "grinch_open":
    case "grinch_turn":
    case "grinch_stolen":
      return { text: fmt(types[n.type], { ...vars, gift: d.gift ?? "" }), href: `${groupHref}/grinch` };
    default:
      return { text: types.unknown, href: groupHref };
  }
}
