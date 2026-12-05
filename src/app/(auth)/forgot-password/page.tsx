import type { Metadata } from "next";
import { PaperSheet } from "@/components/landing/sheet";
import { landingExtra } from "@/i18n/extra/landing";
import { getLocale, getT } from "@/i18n/server";
import { ForgotForm } from "../forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).auth.forgotTitle };
}

export default async function ForgotPasswordPage() {
  const t = await getT();
  const x = landingExtra[await getLocale()];
  return (
    <PaperSheet label={x.forgotLabel}>
      <h1 className="lp-ptitle">{t.auth.forgotTitle}</h1>
      <p className="lp-psub">{t.auth.forgotSubtitle}</p>
      <ForgotForm />
    </PaperSheet>
  );
}
