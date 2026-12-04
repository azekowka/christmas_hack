import type { Metadata } from "next";
import { Alert, Card } from "@/components/ui";
import { getT } from "@/i18n/server";
import { safeNext } from "@/lib/auth";
import { LoginForm } from "../forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).auth.loginTitle };
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const t = await getT();
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? safeNext(sp.next) : undefined;
  return (
    <Card>
      <h1 className="text-2xl font-extrabold">{t.auth.loginTitle}</h1>
      <p className="mb-5 text-muted">{t.auth.loginSubtitle}</p>
      {sp.error ? <Alert tone="error" className="mb-4">{t.auth.callbackError}</Alert> : null}
      {sp.deleted ? <Alert tone="success" className="mb-4">{t.auth.accountDeleted}</Alert> : null}
      <LoginForm next={next} />
    </Card>
  );
}
