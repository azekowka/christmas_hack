import type { Metadata } from "next";
import { Alert, Card } from "@/components/ui";
import { getT } from "@/i18n/server";
import { redirect } from "next/navigation";
import { getCurrentUser, safeNext } from "@/lib/auth";
import { serverEnv } from "@/lib/env";
import { LoginForm } from "../forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).auth.loginTitle };
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const t = await getT();
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? safeNext(sp.next) : undefined;
  if (await getCurrentUser()) redirect(next ?? "/groups");
  return (
    <Card>
      <h1 className="text-2xl font-extrabold">{t.auth.loginTitle}</h1>
      <p className="mb-5 text-muted">{t.auth.loginSubtitle}</p>
      {sp.error ? <Alert tone="error" className="mb-4">{sp.error === "oauth" ? t.errors.oauth : t.auth.callbackError}</Alert> : null}
      {sp.reset ? <Alert tone="success" className="mb-4">{t.auth.resetDone}</Alert> : null}
      {sp.verified ? <Alert tone="success" className="mb-4">{t.auth.verifyEmailTitle}</Alert> : null}
      {sp.deleted ? <Alert tone="success" className="mb-4">{t.auth.accountDeleted}</Alert> : null}
      <LoginForm next={next} google={serverEnv.google() !== null} />
    </Card>
  );
}
