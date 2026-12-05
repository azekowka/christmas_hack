import "server-only";
import { cookies } from "next/headers";
import { DEFAULT_LOCALE, getDictionary, LOCALES, type Locale } from "./index";

/** Locale of the current request (cookie set from the profile; Russian by default). */
export async function getLocale(): Promise<Locale> {
  const value = (await cookies()).get("locale")?.value as Locale | undefined;
  return value && LOCALES.includes(value) ? value : DEFAULT_LOCALE;
}

export async function getT() {
  return getDictionary(await getLocale());
}

/** Dictionary + locale, for pages that also format dates, money and plurals. */
export async function getI18n() {
  const locale = await getLocale();
  return { t: getDictionary(locale), locale };
}
