import ru, { type Dictionary } from "./ru";

export type Locale = "ru" | "kk" | "en";
export const LOCALES: Locale[] = ["ru", "kk", "en"];
export const DEFAULT_LOCALE: Locale = "ru";
export type { Dictionary };

// kk / en will be added here; until then everything falls back to Russian.
const dictionaries: Record<Locale, Dictionary> = { ru, kk: ru, en: ru };

const intlLocale: Record<Locale, string> = { ru: "ru-RU", kk: "kk-KZ", en: "en-US" };

export function getDictionary(locale: Locale = DEFAULT_LOCALE): Dictionary {
  return dictionaries[locale] ?? ru;
}

export function toIntlLocale(locale: Locale = DEFAULT_LOCALE) {
  return intlLocale[locale] ?? "ru-RU";
}

/** "Привет, {name}" + { name: "Аня" } → "Привет, Аня" */
export function fmt(template: string, vars: Record<string, string | number | null | undefined> = {}) {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const v = vars[key];
    return v === undefined || v === null ? "" : String(v);
  });
}

/** Russian-style plural: plural(5, ["день", "дня", "дней"]) → "дней" */
export function plural(n: number, forms: readonly string[], locale: Locale = DEFAULT_LOCALE) {
  const rule = new Intl.PluralRules(toIntlLocale(locale)).select(n);
  if (forms.length < 3) return rule === "one" ? forms[0] : (forms[1] ?? forms[0]);
  if (rule === "one") return forms[0];
  if (rule === "few") return forms[1];
  return forms[2];
}
