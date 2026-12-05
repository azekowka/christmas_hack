import { Dices, Lock, MailPlus, MessagesSquare, NotebookPen, PackageCheck, Plus, TreePine } from "lucide-react";
import type { CSSProperties } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LanguageSwitcher } from "@/components/language-switcher";
import { BowDefs } from "@/components/landing/defs";
import { HeroStage } from "@/components/landing/hero-stage";
import { LaidOnTable } from "@/components/landing/laid-on-table";
import "@/components/landing/landing.css";
import { Alert, Brand, Label9, LinkButton, Stamp, Sticker } from "@/components/ui";
import { landingExtra } from "@/i18n/extra/landing";
import { getLocale, getT } from "@/i18n/server";
import { getCurrentUser } from "@/lib/auth";

// one lucide icon per step, in the order of t.landing.steps (create, invite, wishlists, draw, chat, exchange)
const STEP_ICONS = [TreePine, MailPlus, NotebookPen, Dices, MessagesSquare, PackageCheck];
const STEP_COLORS = ["var(--color-berry-500)", "var(--color-fir)", "var(--color-tang)"];
const SHEET_TILT = [-0.5, 0.4, -0.3, 0.5];

const vars = (v: Record<string, string>) => v as CSSProperties;

export default async function LandingPage({ searchParams }: PageProps<"/">) {
  const { deleted } = await searchParams;
  if (await getCurrentUser()) redirect("/groups");
  const locale = await getLocale();
  const t = await getT();
  const x = landingExtra[locale];

  return (
    <main className="lp-page flex flex-1 flex-col">
      <BowDefs />
      <header className="lp-head">
        <Brand href="/" name={t.brand} className="text-xl sm:text-2xl" />
        <div className="flex items-center gap-3 sm:gap-5">
          <LanguageSwitcher />
          <Link href="/login" className="lp-link hidden text-sm sm:inline">
            {t.auth.toLogin}
          </Link>
        </div>
      </header>

      <div className="lp-hero">
        <div className="lp-copy">
          <Label9 className="text-pine-700">{t.landing.eyebrow}</Label9>
          <h1 className="lp-h1 mt-4">
            {t.landing.hero}
            <i>.</i>
          </h1>
          <p className="lp-sub">{t.landing.subtitle}</p>
          {deleted ? (
            <Alert tone="success" className="mt-6 max-w-md">
              {t.auth.accountDeleted}
            </Alert>
          ) : null}
          <div className="lp-cta">
            <LinkButton href="/register" size="lg">
              {t.landing.start}
            </LinkButton>
            <Link href="/login" className="lp-link">
              {t.landing.login}
            </Link>
          </div>
          <p className="lp-meta label9">{t.landing.freeNote}</p>
        </div>
        <HeroStage s={x} />
      </div>

      <div className="lp-cutline" aria-hidden>
        <svg viewBox="0 0 44 36" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
          <g className="lp-bl">
            <circle cx="8" cy="27" r="5.5" />
            <path d="M12 23L41 6" />
          </g>
          <g className="lp-bl lp-bl2">
            <circle cx="8" cy="9" r="5.5" />
            <path d="M12 13l29 17" />
          </g>
        </svg>
      </div>

      <LaidOnTable>
        <section className="mat lp-mat">
          <svg className="lp-proto" viewBox="0 0 260 260" aria-hidden>
            <g fill="none" stroke="#fff" strokeOpacity=".26">
              <path d="M0 260L260 0M0 260L260 110M0 260L150 0" />
              <circle cx="0" cy="260" r="90" />
              <circle cx="0" cy="260" r="170" />
              <circle cx="0" cy="260" r="250" />
            </g>
          </svg>
          <div className="lp-matin">
            <h2 className="lp-h2 lp-rv">{t.landing.stepsTitle}</h2>
            <ol className="lp-steps">
              {t.landing.steps.map((step, i) => {
                const Icon = STEP_ICONS[i % STEP_ICONS.length];
                const last = i === t.landing.steps.length - 1;
                return (
                  <li key={step.title} className="lp-step lp-rv" style={vars({ "--d": `${(i % 3) * 0.09}s` })}>
                    <div className="lp-step-hang">
                      <div className="twine" />
                      <div className="lp-tagw">
                        <div className="tag lp-tag" style={vars({ "--hole": "#145540" })}>
                          <span className="lp-step-ic" aria-hidden>
                            <Icon strokeWidth={2} />
                          </span>
                          <Label9 className="mt-3 block">
                            {x.step} {String(i + 1).padStart(2, "0")}
                          </Label9>
                          <h3>{step.title}</h3>
                          <p>{step.text}</p>
                        </div>
                      </div>
                      <Sticker color={STEP_COLORS[i % STEP_COLORS.length]} rotate={i % 2 ? 8 : -8} className="lp-step-no">
                        {i + 1}
                      </Sticker>
                      {last ? (
                        <Stamp tone="green" rotate={-9} className="lp-step-stamp">
                          {x.stepDone}
                        </Stamp>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        <section className="lp-wrap lp-env-sec">
          <div className="lp-env lp-rv" style={vars({ "--rr": "-0.6deg" })}>
            <div className="lp-env-flapw" aria-hidden>
              <div className="lp-env-flap" />
              <svg viewBox="0 0 100 118" preserveAspectRatio="none">
                <path d="M0 0L50 118L100 0" fill="none" stroke="rgb(35 23 14 / 0.35)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
              </svg>
            </div>
            <Sticker color="var(--color-berry-500)" rotate={-8} className="lp-env-seal">
              <Lock strokeWidth={2.4} aria-hidden />
            </Sticker>
            <Stamp tone="red" rotate={9} className="lp-env-stamp">
              {x.sealed}
            </Stamp>
            <div className="lp-env-body">
              <h2>{t.landing.privacyTitle}</h2>
              <p>{t.landing.privacyText}</p>
            </div>
          </div>
        </section>

        <section className="lp-wrap lp-faq-sec">
          <h2 className="lp-h2 lp-rv text-center">{t.landing.faqTitle}</h2>
          <div className="lp-faq">
            {t.landing.faq.map((item, i) => (
              <div key={item.q} className="lp-rv" style={vars({ "--d": "0.05s" })}>
                <div className="lp-sheet" style={vars({ "--sr": `${SHEET_TILT[i % SHEET_TILT.length]}deg` })}>
                  {i === 0 ? <i className="tape" style={vars({ right: "-14px", top: "-10px", "--r": "24deg" })} /> : null}
                  <details className="lp-sheet-in">
                    <summary>
                      <span className="lp-q">
                        <Label9 className="mb-1 block">
                          {x.faqKicker} {String(i + 1).padStart(2, "0")}
                        </Label9>
                        {item.q}
                      </span>
                      <span className="lp-plus" aria-hidden>
                        <Plus strokeWidth={2.6} />
                      </span>
                    </summary>
                    <p className="lp-ans">{item.a}</p>
                  </details>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lp-final-sec">
          <div className="lp-parcel lp-rv">
            <svg className="lp-parcel-bow" aria-hidden>
              <use href="#lp-bow" />
            </svg>
            <div className="lp-label">
              <i className="tape" />
              <h2>{t.landing.finalTitle}</h2>
              <LinkButton href="/register" size="lg" className="mt-5">
                {t.landing.start}
              </LinkButton>
              <Label9 className="lp-free block">{t.landing.freeNote}</Label9>
            </div>
          </div>
        </section>

        <footer className="lp-foot">
          <Link href="/privacy">{t.profile.privacyLink}</Link>
        </footer>
      </LaidOnTable>
    </main>
  );
}
