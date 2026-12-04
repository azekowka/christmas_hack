import { Send } from "lucide-react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Alert, Card, LinkButton } from "@/components/ui";
import { getT } from "@/i18n/server";
import { safeNext } from "@/lib/auth";
import { TELEGRAM_COOKIE } from "@/lib/cookie-options";
import { serverEnv } from "@/lib/env";
import { botLink } from "@/lib/telegram/links";
import { LoginForm } from "../forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).auth.loginTitle };
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const t = await getT();
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? safeNext(sp.next) : undefined;
  const telegram = serverEnv.telegram();
  // opened from the Mini App ("I already have an account") — /tg is where the user came from
  const fromMiniApp = next?.startsWith("/tg") ?? false;
  const inTelegram = (await cookies()).has(TELEGRAM_COOKIE);
  return (
    <Card>
      <h1 className="text-2xl font-extrabold">{t.auth.loginTitle}</h1>
      <p className="mb-5 text-muted">{t.auth.loginSubtitle}</p>
      {sp.error ? <Alert tone="error" className="mb-4">{t.auth.callbackError}</Alert> : null}
      {sp.deleted ? <Alert tone="success" className="mb-4">{t.auth.accountDeleted}</Alert> : null}
      <LoginForm next={next} />
      {telegram && inTelegram && !fromMiniApp ? (
        <LinkButton
          href={`/tg${next && next !== "/groups" ? `?next=${encodeURIComponent(next)}` : ""}`}
          variant="secondary"
          className="mt-3 w-full"
        >
          <Send className="size-4" />
          {t.telegram.createAccount}
        </LinkButton>
      ) : null}
      {telegram && !inTelegram ? (
        <p className="mt-5 border-t border-pine-900/10 pt-4 text-center text-sm text-muted">
          {t.telegram.loginHint}{" "}
          <a href={botLink(telegram.username)} className="inline-flex items-center gap-1 font-semibold text-pine-700 hover:underline">
            <Send className="size-3.5" />
            {t.telegram.openInTelegram}
          </a>
        </p>
      ) : null}
    </Card>
  );
}
