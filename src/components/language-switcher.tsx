"use client";

import clsx from "clsx";
import { useOptimistic, useTransition } from "react";
import { setLocale } from "@/app/_actions/locale";
import { LOCALES, type Locale } from "@/i18n";
import { useT } from "@/i18n/client";

const SHORT: Record<Locale, string> = { ru: "Рус", kk: "Қаз", en: "Eng" };

/** Segmented RU / KK / EN control: a strip of card stock, the chosen language is an ink-black tab. Switching is instant (optimistic) and re-renders the page in the new language. */
export function LanguageSwitcher({ className }: { className?: string }) {
  const { t, locale } = useT();
  const [current, setCurrent] = useOptimistic(locale);
  const [pending, startTransition] = useTransition();

  return (
    <div
      role="radiogroup"
      aria-label={t.common.language}
      aria-busy={pending}
      className={clsx("inline-flex gap-0.5 rounded-full bg-card p-[3px] shadow-[0_2px_0_#a9824f,0_5px_6px_-2px_rgb(60_35_10/0.4)]", className)}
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
            "pressable h-10 min-w-11 rounded-full px-2.5 font-display text-[13px] font-black",
            current === l ? "bg-pine-950 text-card" : "text-pine-800 hover:bg-pine-100",
          )}
        >
          {SHORT[l]}
        </button>
      ))}
    </div>
  );
}
