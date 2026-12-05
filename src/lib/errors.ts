import type { Dictionary } from "@/i18n";

const KNOWN_CODES = new Set([
  "not_authenticated",
  "not_a_member",
  "not_organizer",
  "invalid_code",
  "group_closed",
  "group_full",
  "organizer_cannot_leave",
  "cannot_remove_self",
  "draw_in_past",
  "draw_after_exchange",
  "invalid_dates",
  "already_drawn",
  "not_enough_members",
  "not_enough_participants",
  "impossible",
  "draw_failed",
  "no_assignment",
  "invalid_message",
  "too_early_to_reveal",
  "rate_limited",
  "grinch_before_draw",
  "grinch_not_collecting",
  "grinch_not_enough_gifts",
  "grinch_not_playing",
  "grinch_not_your_turn",
  "grinch_bad_gift",
  "grinch_own_gift",
  "grinch_frozen",
  "grinch_no_steal_back",
  "invalid_thanks",
  "validation",
]);

/**
 * Database functions raise exceptions whose message is a machine code.
 * Turn any error into a user-facing message without leaking internals.
 */
export function errorCode(error: { message?: string; code?: string } | null | undefined) {
  if (!error) return "unknown";
  const message = error.message ?? "";
  if (KNOWN_CODES.has(message)) return message;
  if (error.code === "23505") return "exclusion_exists";
  for (const code of KNOWN_CODES) if (message.includes(code)) return code;
  return "unknown";
}

export function errorMessage(t: Dictionary, code: string) {
  return (t.errors as Record<string, string>)[code] ?? t.errors.unknown;
}

export type ActionState = {
  ok?: boolean;
  error?: string;
  message?: string;
  fieldErrors?: Record<string, string>;
};
