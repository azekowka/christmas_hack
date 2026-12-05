"use client";

import { Send } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { errorText } from "@/app/(auth)/forms";
import { markOpenedFromTelegram, useTelegramWebApp } from "@/components/telegram-webapp";
import { Alert, Button, Card, LinkButton, Sticker, buttonClass } from "@/components/ui";
import { useT } from "@/i18n/client";
import { authClient } from "@/lib/auth/client";
import { startParamToPath } from "@/lib/telegram/links";

/**
 * Inside Telegram: the Better Auth Telegram plugin checks the signed launch
 * data and signs in the account tied to this Telegram, or creates one (no
 * e-mail or password). Then the app opens where the bot's button pointed.
 *
 * shortcut: someone with an e-mail account who never linked Telegram gets a
 * second account here; linking lives in the profile (Telegram widget).
 */
export function TelegramEntry({ next, botUrl }: { next: string; botUrl: string | null }) {
  const { t } = useT();
  const webApp = useTelegramWebApp();
  const [error, setError] = useState<string | null>(null);

  const signIn = useCallback(async () => {
    if (!webApp) return;
    setError(null);
    const res = await authClient.signInWithMiniApp(webApp.initData);
    if (res.error) return setError(errorText(t, res.error));
    markOpenedFromTelegram();
    // full load: server components must see the new session cookie
    window.location.replace(startParamToPath(webApp.initDataUnsafe?.start_param) ?? next);
  }, [webApp, next, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one sign-in per launch, the result redirects
    void signIn();
  }, [signIn]);

  if (webApp === null) {
    return (
      <Card className="text-center">
        <Sticker color="var(--color-berry-500)" rotate={-8} className="mx-auto size-16">
          <Send className="size-7" strokeWidth={2.2} aria-hidden />
        </Sticker>
        <h1 className="mt-5 text-2xl font-black">{t.telegram.outsideTitle}</h1>
        <p className="mt-2 text-muted">{t.telegram.outsideText}</p>
        {botUrl ? (
          <a href={botUrl} className={buttonClass("primary", "lg", "mt-5 w-full")}>
            {t.telegram.openBot}
          </a>
        ) : null}
        <LinkButton href={`/login?next=${encodeURIComponent(next)}`} variant="ghost" className="mt-2 w-full">
          {t.landing.login}
        </LinkButton>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="space-y-4">
        <Alert tone="error">{error}</Alert>
        <Button className="w-full" onClick={() => void signIn()}>
          {t.telegram.retry}
        </Button>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col items-center gap-3 py-10 text-center" aria-busy>
      <span aria-hidden className="size-8 animate-spin rounded-full border-4 border-berry-500 border-t-transparent" />
      <p className="font-semibold text-pine-800">{t.telegram.signingIn}</p>
    </Card>
  );
}
