"use client";

import { usePathname, useRouter } from "next/navigation";
import Script from "next/script";
import { useEffect, useSyncExternalStore } from "react";
import { TELEGRAM_COOKIE } from "@/lib/telegram/cookie";

/** The part of Telegram.WebApp (telegram-web-app.js) the app uses. */
export type TelegramWebApp = {
  initData: string;
  version: string;
  ready(): void;
  expand(): void;
  isVersionAtLeast(version: string): boolean;
  setHeaderColor(color: string): void;
  setBackgroundColor(color: string): void;
  disableVerticalSwipes?(): void;
  openLink(url: string): void;
  openTelegramLink(url: string): void;
  showConfirm?(message: string, callback: (ok: boolean) => void): void;
  requestWriteAccess?(callback: (granted: boolean) => void): void;
  initDataUnsafe?: { start_param?: string; user?: { allows_write_to_pm?: boolean } };
  BackButton: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
};

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

const SCRIPT_SRC = "https://telegram.org/js/telegram-web-app.js";
const SKY = "#b9dafe";
/** Pages where Telegram's Back button is hidden (there is nowhere to go back to). */
const ROOTS = new Set(["/", "/groups", "/tg"]);

let status: "loading" | "ready" | "failed" = "loading";
const listeners = new Set<() => void>();
const setStatus = (next: typeof status) => {
  status = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const snapshot = () => {
  if (status === "loading") return undefined;
  const webApp = window.Telegram?.WebApp;
  return status === "ready" && webApp?.initData ? webApp : null;
};

/**
 * Telegram.WebApp when the page runs inside Telegram: `undefined` while the
 * script loads, `null` in an ordinary browser.
 */
export function useTelegramWebApp(): TelegramWebApp | null | undefined {
  return useSyncExternalStore(subscribe, snapshot, () => undefined);
}

export function markOpenedFromTelegram() {
  const crossSite = location.protocol === "https:" ? "; SameSite=None; Secure; Partitioned" : "; SameSite=Lax";
  document.cookie = `${TELEGRAM_COOKIE}=1; Path=/; Max-Age=${60 * 60 * 24 * 30}${crossSite}`;
}

/**
 * Loads Telegram's Mini App script (only on /tg and once the app has been
 * opened from Telegram — no third-party script for ordinary visitors) and
 * makes the app feel native there: full height, matching colours,
 * Telegram's own Back button, and outside links opened by Telegram.
 */
export function TelegramWebApp({ active }: { active: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const webApp = useTelegramWebApp();

  useEffect(() => {
    if (!webApp) return;
    webApp.ready();
    webApp.expand();
    try {
      if (webApp.isVersionAtLeast("6.1")) {
        webApp.setHeaderColor(SKY);
        webApp.setBackgroundColor(SKY);
      }
      if (webApp.isVersionAtLeast("7.7")) webApp.disableVerticalSwipes?.();
    } catch {
      /* older Telegram clients */
    }
  }, [webApp]);

  useEffect(() => {
    if (!webApp?.isVersionAtLeast("6.1")) return;
    const back = webApp.BackButton;
    if (ROOTS.has(pathname)) {
      back.hide();
      return;
    }
    const onBack = () => (window.history.length > 1 ? router.back() : router.push("/groups"));
    back.onClick(onBack);
    back.show();
    return () => back.offClick(onBack);
  }, [webApp, pathname, router]);

  useEffect(() => {
    if (!webApp) return;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin === window.location.origin || !/^https?:$/.test(url.protocol)) return;
      event.preventDefault();
      if (url.hostname === "t.me") webApp.openTelegramLink(url.href);
      else webApp.openLink(url.href);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [webApp]);

  if (!active && pathname !== "/tg") return null;
  return (
    <Script
      id="telegram-web-app"
      src={SCRIPT_SRC}
      strategy="afterInteractive"
      onReady={() => setStatus("ready")}
      onError={() => setStatus("failed")}
    />
  );
}
