import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { getT } from "@/i18n/server";
import { ForgotForm } from "../forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).auth.forgotTitle };
}

export default async function ForgotPasswordPage() {
  const t = await getT();
  return (
    <Card>
      <h1 className="text-2xl font-extrabold">{t.auth.forgotTitle}</h1>
      <p className="mb-5 text-muted">{t.auth.forgotSubtitle}</p>
      <ForgotForm />
    </Card>
  );
}
