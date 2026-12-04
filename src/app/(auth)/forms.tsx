"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/client-ui";
import { Alert, Field, Input } from "@/components/ui";
import { fmt } from "@/i18n";
import { useT } from "@/i18n/client";
import type { ActionState } from "@/lib/errors";
import { forgotPassword, login, register, resetPassword } from "./actions";
import { PhoneForm, SocialButtons } from "./social";

const initial: ActionState = {};

function EmailLoginForm({ next }: { next?: string }) {
  const { t } = useT();
  const [state, action] = useActionState(login, initial);
  return (
    <form action={action} className="space-y-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Field label={t.auth.email} htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required />
      </Field>
      <Field label={t.auth.password} htmlFor="password">
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      {state.error ? <Alert tone="error">{state.error}</Alert> : null}
      <SubmitButton className="w-full" size="lg">
        {t.auth.submitLogin}
      </SubmitButton>
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <Link href="/forgot-password" className="font-semibold text-pine-700 underline-offset-4 hover:underline">
          {t.auth.forgot}
        </Link>
        <span className="text-muted">
          {t.auth.noAccount}{" "}
          <Link
            href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"}
            className="font-bold text-berry-600 underline-offset-4 hover:underline"
          >
            {t.auth.toRegister}
          </Link>
        </span>
      </div>
    </form>
  );
}

/** Sign-in: e-mail + password or phone (code in Telegram), plus Google and Telegram. */
export function LoginForm({ next, google }: { next?: string; google: boolean }) {
  const { t } = useT();
  const [tab, setTab] = useState<"email" | "phone">("email");
  return (
    <div>
      <div role="tablist" className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-pine-50 p-1 text-sm font-bold">
        {(["email", "phone"] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`rounded-xl px-3 py-2 transition ${tab === id ? "bg-white text-pine-800 shadow-sm" : "text-muted"}`}
          >
            {id === "email" ? t.auth.tabEmail : t.auth.tabPhone}
          </button>
        ))}
      </div>
      {tab === "email" ? <EmailLoginForm next={next} /> : <PhoneForm next={next} />}
      <SocialButtons next={next} google={google} />
      {tab === "phone" ? (
        <p className="mt-4 text-center text-sm text-muted">
          {t.auth.noAccount}{" "}
          <Link
            href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"}
            className="font-bold text-berry-600 underline-offset-4 hover:underline"
          >
            {t.auth.toRegister}
          </Link>
        </p>
      ) : null}
    </div>
  );
}

export function RegisterForm({ next, google }: { next?: string; google: boolean }) {
  const { t } = useT();
  const [state, action] = useActionState(register, initial);

  if (state.ok) {
    return (
      <Alert tone="success">
        <p className="font-bold">{t.auth.checkEmailTitle}</p>
        <p>{fmt(t.auth.checkEmailText, { email: state.message })}</p>
      </Alert>
    );
  }

  return (
    <div>
    <form action={action} className="space-y-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Field label={t.auth.name} htmlFor="name" hint={t.auth.nameHint} error={state.fieldErrors?.name}>
        <Input id="name" name="name" autoComplete="given-name" placeholder={t.auth.namePlaceholder} maxLength={60} required />
      </Field>
      <Field label={t.auth.email} htmlFor="email" error={state.fieldErrors?.email}>
        <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required />
      </Field>
      <Field label={t.auth.password} htmlFor="password" hint={t.auth.passwordHint} error={state.fieldErrors?.password}>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="consent" required className="mt-0.5 size-5 accent-berry-500" />
        <span>
          {t.auth.consent}{" "}
          <Link href="/privacy" target="_blank" className="font-semibold text-pine-700 underline">
            {t.auth.consentLink}
          </Link>
        </span>
      </label>
      {state.error && !state.fieldErrors ? <Alert tone="error">{state.error}</Alert> : null}
      <SubmitButton className="w-full" size="lg">
        {t.auth.submitRegister}
      </SubmitButton>
      <p className="text-center text-sm text-muted">
        {t.auth.haveAccount}{" "}
        <Link
          href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}
          className="font-bold text-berry-600 underline-offset-4 hover:underline"
        >
          {t.auth.toLogin}
        </Link>
      </p>
    </form>
    <SocialButtons next={next} google={google} />
    </div>
  );
}

export function ForgotForm() {
  const { t } = useT();
  const [state, action] = useActionState(forgotPassword, initial);
  if (state.ok) return <Alert tone="success">{t.auth.forgotSent}</Alert>;
  return (
    <form action={action} className="space-y-4">
      <Field label={t.auth.email} htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      {state.error ? <Alert tone="error">{state.error}</Alert> : null}
      <SubmitButton className="w-full" size="lg">
        {t.auth.forgotSubmit}
      </SubmitButton>
      <p className="text-center text-sm">
        <Link href="/login" className="font-semibold text-pine-700 hover:underline">
          {t.auth.toLogin}
        </Link>
      </p>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const { t } = useT();
  const [state, action] = useActionState(resetPassword, initial);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <Field label={t.auth.newPassword} htmlFor="password" hint={t.auth.passwordHint}>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      {state.error ? <Alert tone="error">{state.error}</Alert> : null}
      <SubmitButton className="w-full" size="lg">
        {t.auth.resetSubmit}
      </SubmitButton>
    </form>
  );
}
