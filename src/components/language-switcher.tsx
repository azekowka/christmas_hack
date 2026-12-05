"use client";

import clsx from "clsx";
import { useOptimistic, useTransition } from "react";
import { setLocale } from "@/app/_actions/locale";
import { LOCALES, type Locale } from "@/i18n";
import { useT } from "@/i18n/client";

const SHORT: Record<Locale, string> = { ru: "Рус", kk: "Қаз", en: "Eng" };

/** Segmented RU / KK / EN control. Switching is instant (optimistic) and re-renders the page in the new language. */
export function LanguageSwitcher({ className }: { className?: string }) {
  const { t, locale } = useT();
  const [current, setCurrent] = useOptimistic(locale);
  const [pending, startTransition] = useTransition();

  return (
    <div
      role="radiogroup"
      aria-label={t.common.language}
      aria-busy={pending}
      className={clsx("inline-flex rounded-full bg-white/60 p-0.5 ring-1 ring-pine-900/10 backdrop-blur", className)}
    >
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={current === l}
          aria-label={t.common.languages[l]}
          lang={l}
          onClick={() =>
            startTransition(async () => {
              setCurrent(l);
              await setLocale(l);
            })
          }
          className={clsx(
            "pressable rounded-full px-2.5 py-1 text-xs font-bold",
            current === l ? "bg-pine-900 text-white shadow-sm" : "text-pine-800 hover:bg-white",
          )}
        >
          {SHORT[l]}
        </button>
      ))}
    </div>
  );
}
