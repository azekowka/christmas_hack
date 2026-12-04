import { redirect } from "next/navigation";
import { Alert, Card, LinkButton } from "@/components/ui";
import { getT } from "@/i18n/server";
import { getCurrentUser } from "@/lib/auth";

export default async function LandingPage({ searchParams }: PageProps<"/">) {
  const { deleted } = await searchParams;
  if (await getCurrentUser()) redirect("/groups");
  const t = await getT();

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 pt-10 pb-16">
      <header className="text-center text-white">
        <div className="text-7xl drop-shadow-lg" aria-hidden>
          🎅
        </div>
        <p className="mt-2 font-display text-2xl text-gold-400">{t.brand}</p>
        <h1 className="mx-auto mt-3 max-w-xl font-display text-5xl leading-tight drop-shadow sm:text-6xl">
          {t.landing.hero}
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-lg text-white/80">{t.landing.subtitle}</p>
        {deleted ? (
          <Alert tone="success" className="mx-auto mt-6 max-w-md">
            {t.auth.accountDeleted}
          </Alert>
        ) : null}
        <div className="mx-auto mt-8 flex max-w-md flex-col gap-3 sm:flex-row sm:justify-center">
          <LinkButton href="/register" variant="gold" size="lg">
            🎁 {t.landing.start}
          </LinkButton>
          <LinkButton href="/login" variant="secondary" size="lg">
            {t.landing.login}
          </LinkButton>
        </div>
      </header>

      <section className="mt-14">
        <h2 className="mb-4 text-center font-display text-4xl text-white drop-shadow">{t.landing.stepsTitle}</h2>
        <ol className="grid gap-3 sm:grid-cols-2">
          {t.landing.steps.map((step, i) => (
            <li key={step.title}>
              <Card className="flex h-full items-start gap-4">
                <span className="text-4xl" aria-hidden>
                  {step.icon}
                </span>
                <div>
                  <p className="font-extrabold">
                    <span className="text-berry-500">{i + 1}.</span> {step.title}
                  </p>
                  <p className="mt-1 text-sm text-muted">{step.text}</p>
                </div>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <Card className="mt-6 bg-gradient-to-br from-snow to-gold-100">
        <p className="text-lg font-extrabold">🤫 {t.landing.privacyTitle}</p>
        <p className="mt-1 text-sm text-muted">{t.landing.privacyText}</p>
      </Card>

      <footer className="mt-10 text-center text-sm text-white/60">
        <a href="/privacy" className="hover:text-white">
          {t.profile.privacyLink}
        </a>
      </footer>
    </main>
  );
}
