import type { Metadata } from "next";
import { Alert, Card } from "@/components/ui";
import { getT } from "@/i18n/server";
import { ResetForm } from "../forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).auth.resetTitle };
}

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const t = await getT();
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  return (
    <Card>
      <h1 className="mb-5 text-2xl font-extrabold">{t.auth.resetTitle}</h1>
      {token && !sp.error ? <ResetForm token={token} /> : <Alert tone="error">{t.auth.callbackError}</Alert>}
    </Card>
  );
}
