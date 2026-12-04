import { toIntlLocale, type Locale } from "@/i18n";

export function formatMoney(amount: number, currency: string, locale: Locale = "ru") {
  try {
    return new Intl.NumberFormat(toIntlLocale(locale), {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
}

/** A calendar date stored as 'YYYY-MM-DD' (no time zone shift). */
export function formatDate(isoDate: string, locale: Locale = "ru") {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat(toIntlLocale(locale), {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d, 12)));
}

/** A moment in time shown in the group's time zone. */
export function formatDateTime(iso: string, timeZone: string, locale: Locale = "ru") {
  try {
    return new Intl.DateTimeFormat(toIntlLocale(locale), {
      day: "numeric",
      month: "long",
      hour: "2-digit",
      minute: "2-digit",
      timeZone,
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleString(toIntlLocale(locale));
  }
}

export function formatTime(iso: string, locale: Locale = "ru") {
  return new Intl.DateTimeFormat(toIntlLocale(locale), {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** Today's date ('YYYY-MM-DD') in a given IANA time zone. */
export function todayIn(timeZone: string) {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/** Whole days from today (in tz) until a 'YYYY-MM-DD' date. Negative if past. */
export function daysUntil(isoDate: string, timeZone: string) {
  const [y1, m1, d1] = todayIn(timeZone).split("-").map(Number);
  const [y2, m2, d2] = isoDate.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}
