"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Dictionary, Locale } from "./index";

const I18nContext = createContext<{ t: Dictionary; locale: Locale } | null>(null);

export function I18nProvider({
  dict,
  locale,
  children,
}: {
  dict: Dictionary;
  locale: Locale;
  children: ReactNode;
}) {
  return <I18nContext value={{ t: dict, locale }}>{children}</I18nContext>;
}

export function useT() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useT must be used inside <I18nProvider>");
  return ctx;
}
