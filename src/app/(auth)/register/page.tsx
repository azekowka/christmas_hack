import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { getT } from "@/i18n/server";
import { safeNext } from "@/lib/auth";
import { RegisterForm } from "../forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).auth.registerTitle };
}

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const t = await getT();
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? safeNext(sp.next) : undefined;
  return (
    <Card>
      <h1 className="text-2xl font-extrabold">{t.auth.registerTitle}</h1>
      <p className="mb-5 text-muted">{t.auth.registerSubtitle}</p>
      <RegisterForm next={next} />
    </Card>
  );
}
