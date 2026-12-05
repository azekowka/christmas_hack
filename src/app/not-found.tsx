import type { CSSProperties } from "react";
import { LinkButton } from "@/components/ui";
import { PaperSheet } from "@/components/landing/sheet";
import { landingExtra } from "@/i18n/extra/landing";
import { getLocale, getT } from "@/i18n/server";

export default async function NotFound() {
  const t = await getT();
  const x = landingExtra[await getLocale()];
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-16 text-center">
      <div className="flex flex-col items-center">
        <div className="twine relative z-10 -mb-4 h-14" aria-hidden />
        <div className="paper-shadow">
          <div className="tag w-56 px-4 pt-11 pb-6" style={{ "--hole": "#d7b98c" } as CSSProperties}>
            <span className="label9 block">{x.notFoundLabel}</span>
            <h1 className="mt-1 font-display text-7xl leading-none font-black text-berry-500">404</h1>
          </div>
        </div>
      </div>
      <PaperSheet className="mt-8 w-full" tilt={0.5} tapes={false}>
        <p className="text-pine-800">{t.errors.notFound}</p>
        <LinkButton href="/groups" variant="gold" size="lg" className="mt-5">
          {t.nav.groups}
        </LinkButton>
      </PaperSheet>
    </main>
  );
}
