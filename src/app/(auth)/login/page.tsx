import { Send } from "lucide-react";
import type { Metadata } from "next";
import { PaperSheet } from "@/components/landing/sheet";
import { Alert } from "@/components/ui";
import { landingExtra } from "@/i18n/extra/landing";
import { getLocale, getT } from "@/i18n/server";
import { redirect } from "next/navigation";
import { getCurrentUser, safeNext } from "@/lib/auth";
import { serverEnv } from "@/lib/env";
import { botLink } from "@/lib/telegram/links";
import { LoginForm } from "../forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).auth.loginTitle };
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const t = await getT();
  const x = landingExtra[await getLocale()];
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? safeNext(sp.next) : undefined;
  if (await getCurrentUser()) redirect(next ?? "/groups");
  const telegram = serverEnv.telegram();
  return (
    <PaperSheet label={x.authLabel}>
      <h1 className="lp-ptitle">{t.auth.loginTitle}</h1>
      <p className="lp-psub">{t.auth.loginSubtitle}</p>
      {sp.error ? <Alert tone="error" className="mb-4">{sp.error === "oauth" ? t.errors.oauth : t.auth.callbackError}</Alert> : null}
      {sp.reset ? <Alert tone="success" className="mb-4">{t.auth.resetDone}</Alert> : null}
      {sp.deleted ? <Alert tone="success" className="mb-4">{t.auth.accountDeleted}</Alert> : null}
      <LoginForm next={next} google={serverEnv.google() !== null} />
      {telegram ? (
        <p className="mt-5 border-t-2 border-dashed border-pine-900/25 pt-4 text-center text-sm text-muted">
          {t.telegram.loginHint}{" "}
          <a href={botLink(telegram.username)} className="inline-flex items-center gap-1 font-semibold text-pine-700 hover:underline">
            <Send className="size-3.5" />
            {t.telegram.openInTelegram}
          </a>
        </p>
      ) : null}
    </PaperSheet>
  );
}
