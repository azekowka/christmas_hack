import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).privacy.title };
}

export default async function PrivacyPage() {
  const t = await getT();
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8">
      <Link href="/" className="mb-4 inline-block text-xl font-extrabold tracking-tight text-pine-900">
        {t.brand.toLowerCase()}
        <span className="text-berry-500">.</span>
      </Link>
      <Card>
        <h1 className="text-3xl font-extrabold text-pine-900">{t.privacy.title}</h1>
        <p className="mt-1 text-sm text-muted">{t.privacy.updated}</p>
        <p className="mt-4">{t.privacy.intro}</p>
        {t.privacy.sections.map((section) => (
          <section key={section.title} className="mt-6">
            <h2 className="text-lg font-extrabold">{section.title}</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed marker:text-berry-500">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
        <p className="mt-6 text-sm text-muted">{t.privacy.contact}</p>
      </Card>
    </main>
  );
}
