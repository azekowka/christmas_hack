import type { Metadata } from "next";
import { PaperSheet } from "@/components/landing/sheet";
import { Stamp } from "@/components/ui";
import { landingExtra } from "@/i18n/extra/landing";
import { getLocale, getT } from "@/i18n/server";
import { redirect } from "next/navigation";
import { getCurrentUser, safeNext } from "@/lib/auth";
import { serverEnv } from "@/lib/env";
import { RegisterForm } from "../forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).auth.registerTitle };
}

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const t = await getT();
  const x = landingExtra[await getLocale()];
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? safeNext(sp.next) : undefined;
  if (await getCurrentUser()) redirect(next ?? "/groups");
  return (
    <PaperSheet
      label={x.registerLabel}
      tilt={0.4}
      badge={
        <Stamp tone="green" rotate={-6} className="!px-2 !py-1 !text-[11px]">
          {x.freeStamp}
        </Stamp>
      }
    >
      <h1 className="lp-ptitle">{t.auth.registerTitle}</h1>
      <p className="lp-psub">{t.auth.registerSubtitle}</p>
      <RegisterForm next={next} google={serverEnv.google() !== null} />
    </PaperSheet>
  );
}
