import { toIntlLocale, type Locale } from "@/i18n";

export function formatPriceRange(min: number, max: number, currency: string, locale: Locale = "ru") {
  return `${formatMoney(min, currency, locale)} – ${formatMoney(max, currency, locale)}`;
}

export function formatMoney(amount: number, currency: string, locale: Locale = "ru") {
  try {
    return new Intl.NumberFormat(toIntlLocale(locale), {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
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

function tzOffsetMinutes(utcMs: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - utcMs) / 60_000);
}

/** '2026-12-20T18:00' in 'Asia/Almaty' → ISO timestamp in UTC. Null if invalid. */
export function zonedLocalToUtcIso(local: string, timeZone: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  try {
    const off1 = tzOffsetMinutes(guess, timeZone);
    let utc = guess - off1 * 60_000;
    const off2 = tzOffsetMinutes(utc, timeZone);
    if (off2 !== off1) utc = guess - off2 * 60_000; // DST edge
    return new Date(utc).toISOString();
  } catch {
    return null;
  }
}

/** ISO timestamp → 'YYYY-MM-DDTHH:mm' as seen in a time zone (for datetime-local inputs). */
export function utcIsoToZonedLocal(iso: string, timeZone: string): string {
  const ms = new Date(iso).getTime();
  const local = new Date(ms + tzOffsetMinutes(ms, timeZone) * 60_000);
  return local.toISOString().slice(0, 16);
}

/** 'YYYY-MM-DD' + n days */
export function addDays(isoDate: string, days: number) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
