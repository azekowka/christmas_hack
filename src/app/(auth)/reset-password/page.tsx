import type { Metadata } from "next";
import { PaperSheet } from "@/components/landing/sheet";
import { Alert } from "@/components/ui";
import { landingExtra } from "@/i18n/extra/landing";
import { getLocale, getT } from "@/i18n/server";
import { ResetForm } from "../forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).auth.resetTitle };
}

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const t = await getT();
  const x = landingExtra[await getLocale()];
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  return (
    <PaperSheet label={x.resetLabel}>
      <h1 className="lp-ptitle mb-5">{t.auth.resetTitle}</h1>
      {token && !sp.error ? <ResetForm token={token} /> : <Alert tone="error">{t.auth.callbackError}</Alert>}
    </PaperSheet>
  );
}
