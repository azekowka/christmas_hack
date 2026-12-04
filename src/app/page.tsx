import { Plus, Send } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Alert, Card, LinkButton } from "@/components/ui";
import { LanguageSwitcher } from "@/components/language-switcher";
import { WinterScene } from "@/components/winter-scene";
import { getT } from "@/i18n/server";
import { getCurrentUser } from "@/lib/auth";
import { serverEnv } from "@/lib/env";
import { botLink } from "@/lib/telegram/links";

export default async function LandingPage({ searchParams }: PageProps<"/">) {
  const { deleted } = await searchParams;
  if (await getCurrentUser()) redirect("/groups");
  const t = await getT();
  const telegram = serverEnv.telegram();

  return (
    <main className="flex flex-1 flex-col">
      <header className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4 pt-[env(safe-area-inset-top)]">
        <span className="text-lg font-extrabold tracking-tight text-pine-900">
          {t.brand.toLowerCase()}
          <span className="text-berry-500">.</span>
        </span>
        <div className="flex items-center gap-3">
          <LanguageSwitcher />
          <Link href="/login" className="text-sm font-semibold text-pine-800 underline-offset-4 hover:underline">
            {t.auth.toLogin}
          </Link>
        </div>
      </header>

      <section className="relative flex flex-col items-center overflow-hidden pt-10 text-center">
        <div className="relative z-10 mx-auto max-w-2xl px-4">
          <p className="text-xs font-semibold tracking-[0.2em] text-pine-700 uppercase">{t.landing.eyebrow}</p>
          <h1 className="mt-3 text-4xl leading-[1.08] font-extrabold text-pine-900 sm:text-6xl">
            {t.landing.hero}
            <span className="text-berry-500">.</span>
          </h1>
          <p className="mx-auto mt-4 max-w-[52ch] text-[17px] leading-relaxed text-pine-800/80">{t.landing.subtitle}</p>
          {deleted ? (
            <Alert tone="success" className="mx-auto mt-6 max-w-md text-left">
              {t.auth.accountDeleted}
            </Alert>
          ) : null}
          <div className="mx-auto mt-7 flex max-w-sm flex-col items-center gap-3">
            <LinkButton href="/register" size="lg" className="w-full">
              {t.landing.start}
            </LinkButton>
            <Link href="/login" className="text-sm font-semibold text-pine-800 underline underline-offset-4">
              {t.landing.login}
            </Link>
            {telegram ? (
              <a
                href={botLink(telegram.username)}
                className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-pine-700 hover:underline"
              >
                <Send className="size-4" />
                {t.telegram.openInTelegram}
              </a>
            ) : null}
          </div>
        </div>
        <WinterScene className="-mt-2 h-auto w-full sm:-mt-20" />
      </section>

      <div className="bg-white pb-16">
        <section className="mx-auto max-w-5xl px-4 pt-6">
          <h2 className="text-center text-3xl font-extrabold text-pine-900 sm:text-4xl">{t.landing.stepsTitle}</h2>
          <ol className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {t.landing.steps.map((step, i) => (
              <li key={step.title} className="snowcap rounded-2xl bg-snow p-5 shadow-(--shadow-card) ring-1 ring-pine-900/5">
                <div className="flex items-center gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-pine-100 text-sm font-bold text-pine-900 tabular-nums">
                    {i + 1}
                  </span>
                  <h3 className="font-bold text-pine-900">{step.title}</h3>
                </div>
                <p className="mt-2 pl-11 text-sm leading-relaxed text-muted">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mx-auto mt-12 max-w-3xl px-4">
          <Card className="bg-gradient-to-br from-snow to-gold-100 text-center">
            <p className="text-lg font-bold text-pine-900">{t.landing.privacyTitle}</p>
            <p className="mx-auto mt-1 max-w-[60ch] text-sm text-muted">{t.landing.privacyText}</p>
          </Card>
        </section>

        <section className="mx-auto mt-14 max-w-2xl px-4">
          <h2 className="text-center text-3xl font-extrabold text-pine-900 sm:text-4xl">{t.landing.faqTitle}</h2>
          <div className="mt-6 space-y-3">
            {t.landing.faq.map((item) => (
              <details key={item.q} className="rounded-2xl bg-snow shadow-(--shadow-card) ring-1 ring-pine-900/5">
                <summary className="flex cursor-pointer items-center justify-between gap-4 px-5 py-4 font-semibold text-pine-900">
                  {item.q}
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-pine-100">
                    <Plus className="faq-icon size-4" aria-hidden />
                  </span>
                </summary>
                <p className="px-5 pb-5 text-sm leading-relaxed text-muted">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mx-auto mt-16 max-w-xl px-4 text-center">
          <h2 className="text-3xl font-extrabold text-pine-900">{t.landing.finalTitle}</h2>
          <LinkButton href="/register" size="lg" className="mt-6">
            {t.landing.start}
          </LinkButton>
          <p className="mt-3 text-xs text-muted">{t.landing.freeNote}</p>
          <Link href="/privacy" className="mt-8 block text-sm text-muted underline-offset-4 hover:underline">
            {t.profile.privacyLink}
          </Link>
        </section>
      </div>
    </main>
  );
}
