"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useTransition } from "react";
import { useTelegramWebApp } from "@/components/telegram-webapp";
import { Alert, Button, Card, LinkButton, buttonClass } from "@/components/ui";
import { fmt } from "@/i18n";
import { useT } from "@/i18n/client";
import { telegramCreateAccount, telegramLinkCurrent, telegramSignIn, type TelegramEntryResult } from "./actions";

type Action = (initData: string, next: string) => Promise<TelegramEntryResult>;

/**
 * Inside Telegram: hands the signed launch data to the server, which signs
 * the user in and redirects. A first-time user chooses between a new
 * Telegram-only account and linking an existing e-mail account.
 */
export function TelegramEntry({ next, botUrl }: { next: string; botUrl: string | null }) {
  const { t } = useT();
  const webApp = useTelegramWebApp();
  const [result, setResult] = useState<TelegramEntryResult | null>(null);
  const [pending, startTransition] = useTransition();
  const initData = webApp?.initData ?? "";

  const run = useCallback(
    (action: Action) =>
      startTransition(async () => {
        // a successful action redirects and returns nothing
        const res = await action(initData, next);
        if (res) setResult(res);
      }),
    [initData, next],
  );

  useEffect(() => {
    if (initData) run(telegramSignIn);
  }, [initData, run]);

  if (webApp === null) {
    return (
      <Card className="text-center">
        <div className="text-5xl" aria-hidden>
          🎅
        </div>
        <h1 className="mt-3 text-2xl font-extrabold">{t.telegram.outsideTitle}</h1>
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

  if (!result || pending) {
    return (
      <Card className="flex flex-col items-center gap-3 py-10 text-center" aria-busy>
        <span aria-hidden className="size-8 animate-spin rounded-full border-4 border-berry-500 border-t-transparent" />
        <p className="font-semibold text-pine-800">{t.telegram.signingIn}</p>
      </Card>
    );
  }

  if ("error" in result) {
    return (
      <Card className="space-y-4">
        <Alert tone="error">{result.error}</Alert>
        <Button className="w-full" onClick={() => run(telegramSignIn)}>
          {t.telegram.retry}
        </Button>
      </Card>
    );
  }

  const { name, current } = result.unlinked;
  if (current) {
    return (
      <Card className="space-y-4 text-center">
        <h1 className="text-2xl font-extrabold">{t.telegram.linkTitle}</h1>
        <p className="text-muted">{fmt(t.telegram.linkText, { name: current })}</p>
        <Button size="lg" className="w-full" onClick={() => run(telegramLinkCurrent)}>
          {t.telegram.linkCurrent}
        </Button>
        <Button variant="ghost" className="w-full" onClick={() => run(telegramCreateAccount)}>
          {t.telegram.newAccountInstead}
        </Button>
      </Card>
    );
  }

  return (
    <Card className="space-y-4 text-center">
      <div className="text-5xl" aria-hidden>
        🎄
      </div>
      <h1 className="text-2xl font-extrabold">{fmt(t.telegram.welcomeTitle, { name })}</h1>
      <p className="text-muted">{t.telegram.welcomeText}</p>
      <Button size="lg" className="w-full" onClick={() => run(telegramCreateAccount)}>
        {t.telegram.createAccount}
      </Button>
      <p className="text-xs text-muted">
        {t.telegram.consent}{" "}
        <Link href="/privacy" className="font-semibold text-pine-700 underline">
          {t.auth.consentLink}
        </Link>
      </p>
      <LinkButton
        href={`/login?next=${encodeURIComponent(`/tg?next=${encodeURIComponent(next)}`)}`}
        variant="secondary"
        className="w-full"
      >
        {t.telegram.haveAccount}
      </LinkButton>
    </Card>
  );
}
