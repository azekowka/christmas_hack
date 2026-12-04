import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { getT } from "@/i18n/server";
import { ResetForm } from "../forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).auth.resetTitle };
}

export default async function ResetPasswordPage() {
  const t = await getT();
  return (
    <Card>
      <h1 className="mb-5 text-2xl font-extrabold">{t.auth.resetTitle}</h1>
      <ResetForm />
    </Card>
  );
}
