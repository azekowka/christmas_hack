import type { Locale } from "@/i18n";

/**
 * t.me deep links. A start parameter (`?start=` for the bot, `?startapp=`
 * for the Mini App) may use only A-Z a-z 0-9 _ - and is short, so app
 * routes are packed into a few prefixes and unpacked on the server.
 */

const JOIN = /^join_([A-Za-z0-9]{4,16})$/;
const GROUP = /^g_([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
const LINK = /^link_([A-Za-z0-9_-]{32,48})$/;

export const joinStartParam = (code: string) => `join_${code.replace(/[^A-Za-z0-9]/g, "")}`;
export const groupStartParam = (groupId: string) => `g_${groupId}`;
export const linkStartParam = (token: string) => `link_${token}`;

/** App route for a start parameter, or null if it is not one of ours. */
export function startParamToPath(param: string | null | undefined): string | null {
  if (!param) return null;
  const join = JOIN.exec(param);
  if (join) return `/join/${join[1].toUpperCase()}`;
  const group = GROUP.exec(param);
  if (group) return `/groups/${group[1].toLowerCase()}`;
  return null;
}

/** One-time "connect Telegram" token from a `/start link_…` payload. */
export function linkTokenFromStartParam(param: string | null | undefined): string | null {
  return (param && LINK.exec(param)?.[1]) || null;
}

/** Chat with the bot; with a payload the bot receives `/start <payload>`. */
export function botLink(username: string, start?: string) {
  return `https://t.me/${username}${start ? `?start=${encodeURIComponent(start)}` : ""}`;
}

/** Telegram's "share to a chat" picker. */
export function telegramShareLink(url: string, text: string) {
  return `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
}

/** Mini App entry: /tg signs the user in from initData and then opens `next`. */
export function miniAppUrl(siteUrl: string, next = "/groups") {
  return `${siteUrl}/tg${next && next !== "/groups" ? `?next=${encodeURIComponent(next)}` : ""}`;
}

/** Interface language for a Telegram `language_code`. */
export function localeFromTelegram(languageCode: string | undefined): Locale {
  const lang = (languageCode ?? "").toLowerCase().split("-")[0];
  if (lang === "kk") return "kk";
  if (!lang || ["ru", "uk", "be", "uz", "ky", "tg"].includes(lang)) return "ru";
  return "en";
}

/** Display name for a new account: Telegram first + last name, 1–60 characters. */
export function nameFromTelegram(user: { first_name: string; last_name?: string; username?: string }) {
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  return (name || user.username || "").slice(0, 60);
}
