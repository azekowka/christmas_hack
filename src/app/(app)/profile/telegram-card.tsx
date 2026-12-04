"use client";

import { LinkOff, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useTelegramWebApp } from "@/components/telegram-webapp";
import { Alert, Button } from "@/components/ui";
import { useT } from "@/i18n/client";
import { confirmTelegramChat, setTelegramNotifications, startTelegramLink, unlinkTelegram } from "./telegram-actions";

export type TelegramStatus = { username: string | null; chatReady: boolean; notifications: boolean } | null;

export function TelegramSettings({
  status,
  telegramOnly,
  botUrl,
}: {
  status: TelegramStatus;
  telegramOnly: boolean;
  botUrl: string;
}) {
  const { t } = useT();
  const router = useRouter();
  const webApp = useTelegramWebApp();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);

  // linking finishes in Telegram: show the new state when the user comes back
  useEffect(() => {
    if (!waiting) return;
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [waiting, router]);

  const act = (fn: () => Promise<{ error?: string }>) =>
    startTransition(async () => {
      setError(null);
      const res = await fn();
      if (res.error) setError(res.error);
    });

  const openInTelegram = (url: string, tab?: Window | null) => {
    setWaiting(true);
    if (webApp) webApp.openTelegramLink(url);
    else if (tab) tab.location.href = url;
    else window.location.href = url;
  };

  function connect() {
    // open the tab right away: browsers block pop-ups opened after an await
    const tab = webApp ? null : window.open("", "_blank");
    act(async () => {
      const res = await startTelegramLink();
      if (res.url) openInTelegram(res.url, tab);
      else tab?.close();
      return res;
    });
  }

  function allowMessages() {
    if (webApp?.requestWriteAccess && webApp.isVersionAtLeast("6.9")) {
      webApp.requestWriteAccess((granted) => granted && act(confirmTelegramChat));
    } else {
      openInTelegram(botUrl, webApp ? null : window.open("", "_blank"));
    }
  }

  function disconnect() {
    const go = () => act(unlinkTelegram);
    if (webApp?.showConfirm && webApp.isVersionAtLeast("6.2")) {
      webApp.showConfirm(t.telegram.disconnectConfirm, (ok) => ok && go());
    } else if (window.confirm(t.telegram.disconnectConfirm)) {
      go();
    }
  }

  if (!status) {
    return (
      <div className="space-y-3">
        <Button className="w-full" onClick={connect} disabled={pending}>
          <Send className="size-4" />
          {t.telegram.connect}
        </Button>
        <p className="text-center text-xs text-muted">{t.telegram.connectHint}</p>
        {error ? <Alert tone="error">{error}</Alert> : null}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="flex items-center gap-2 font-semibold text-pine-800">
        <span aria-hidden className="size-2.5 rounded-full bg-pine-600" />
        {t.telegram.connected}
        {status.username ? <span className="text-muted">@{status.username}</span> : null}
      </p>
      {!status.chatReady ? (
        <Alert tone="warning">
          <p>{t.telegram.botBlocked}</p>
          <Button size="sm" variant="secondary" className="mt-2" onClick={allowMessages} disabled={pending}>
            {t.telegram.allowMessages}
          </Button>
        </Alert>
      ) : null}
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-white p-3 ring-1 ring-pine-900/10">
        <input
          type="checkbox"
          defaultChecked={status.notifications}
          disabled={pending}
          onChange={(e) => {
            const enabled = e.target.checked;
            act(() => setTelegramNotifications(enabled));
          }}
          className="mt-0.5 size-5 shrink-0 accent-pine-600"
        />
        <span>
          <span className="block font-bold">{t.telegram.notifications}</span>
          <span className="text-sm text-muted">{t.telegram.notificationsHint}</span>
        </span>
      </label>
      {telegramOnly ? (
        <p className="text-xs text-muted">{t.telegram.onlyLogin}</p>
      ) : (
        <Button variant="ghost" size="sm" className="w-full" onClick={disconnect} disabled={pending}>
          <LinkOff className="size-4" />
          {t.telegram.disconnect}
        </Button>
      )}
      {error ? <Alert tone="error">{error}</Alert> : null}
    </div>
  );
}
