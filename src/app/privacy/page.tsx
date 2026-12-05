import type { Metadata } from "next";
import { PaperSheet } from "@/components/landing/sheet";
import { Brand, Label9 } from "@/components/ui";
import { landingExtra } from "@/i18n/extra/landing";
import { getLocale, getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).privacy.title };
}

export default async function PrivacyPage() {
  const t = await getT();
  const x = landingExtra[await getLocale()];
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8">
      <Brand href="/" name={t.brand} className="mb-6 text-2xl" />
      <PaperSheet label={x.privacyLabel} tilt={-0.25}>
        <h1 className="lp-ptitle">{t.privacy.title}</h1>
        <p className="label9 mt-2">{t.privacy.updated}</p>
        <p className="mt-4 leading-relaxed">{t.privacy.intro}</p>
        {t.privacy.sections.map((section, i) => (
          <section key={section.title} className="mt-7 border-t-2 border-dashed border-pine-900/25 pt-5">
            <Label9 className="text-berry-600">{String(i + 1).padStart(2, "0")}</Label9>
            <h2 className="mt-1 font-display text-xl leading-tight font-black">{section.title}</h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed marker:text-berry-500">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
        <p className="mt-7 text-sm text-muted">{t.privacy.contact}</p>
      </PaperSheet>
    </main>
  );
}
