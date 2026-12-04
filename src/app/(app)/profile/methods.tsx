"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { SubmitButton } from "@/components/client-ui";
import { Alert, Field, Input, buttonClass } from "@/components/ui";
import { fmt } from "@/i18n";
import { useT } from "@/i18n/client";
import { authClient } from "@/lib/auth/client";
import { authErrorKey } from "@/lib/auth/errors";
import type { ActionState } from "@/lib/errors";
import { normalizePhone } from "@/lib/phone";
import { addEmailLogin } from "./actions";

export type Methods = { email: string | null; google: string | null; telegram: boolean; phone: string | null };

function Row({ title, detail, linked, action }: { title: string; detail?: string | null; linked: boolean; action?: React.ReactNode }) {
  const { t } = useT();
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div>
        <p className="font-bold">{title}</p>
        <p className="text-sm text-muted">{linked ? detail || t.auth.linked : "—"}</p>
      </div>
      {action}
    </li>
  );
}

function EmailLoginForm() {
  const { t } = useT();
  const [state, action] = useActionState<ActionState, FormData>(addEmailLogin, {});
  if (state.ok) return <Alert tone="success">{fmt(t.auth.checkEmailText, { email: state.message })}</Alert>;
  return (
    <form action={action} className="w-full space-y-3 pt-2">
      <p className="text-sm text-muted">{t.auth.emailChangeHint}</p>
      <Field label={t.auth.email} htmlFor="add-email">
        <Input id="add-email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label={t.auth.password} htmlFor="add-password" hint={t.auth.passwordHint}>
        <Input id="add-password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      {state.error ? <Alert tone="error">{state.error}</Alert> : null}
      <SubmitButton size="md">{t.auth.link}</SubmitButton>
    </form>
  );
}

function PhoneLink() {
  const { t } = useT();
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const errText = (e: unknown) => (t.errors as Record<string, string>)[authErrorKey({ body: e })] ?? t.errors.unknown;

  async function send() {
    const normalized = normalizePhone(phone);
    if (!normalized) return setError(t.errors.phone_invalid);
    setBusy(true);
    setError(null);
    const res = await authClient.phoneNumber.sendOtp({ phoneNumber: normalized });
    setBusy(false);
    if (res.error) setError(errText(res.error));
    else setSent(true);
  }
  async function verify() {
    setBusy(true);
    setError(null);
    const res = await authClient.phoneNumber.verify({
      phoneNumber: normalizePhone(phone) ?? phone,
      code: code.replace(/\D/g, ""),
      updatePhoneNumber: true,
    });
    setBusy(false);
    if (res.error) setError(errText(res.error));
    else router.refresh();
  }

  return (
    <div className="w-full space-y-3 pt-2">
      {!sent ? (
        <>
          <Field label={t.auth.phone} htmlFor="link-phone" hint={t.auth.phoneHint}>
            <Input id="link-phone" type="tel" inputMode="tel" placeholder={t.auth.phonePlaceholder} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <button type="button" disabled={busy} onClick={send} className={buttonClass("secondary", "md")}>
            {t.auth.getCode}
          </button>
        </>
      ) : (
        <>
          <Field label={t.auth.code} htmlFor="link-code">
            <Input id="link-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
          </Field>
          <button type="button" disabled={busy || code.length < 6} onClick={verify} className={buttonClass("primary", "md")}>
            {t.auth.link}
          </button>
        </>
      )}
      {error ? <Alert tone="error">{error}</Alert> : null}
    </div>
  );
}

function TelegramLink({ onLinked }: { onLinked: () => void }) {
  const { t } = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let widget: { destroy: () => void } | null = null;
    let cancelled = false;
    void authClient
      .initTelegramWidget(el, { size: "medium" }, async (data) => {
        const res = await authClient.linkTelegram(data);
        if (res.error) setError(t.errors.social_taken);
        else onLinked();
      })
      .then((w) => (cancelled ? w.destroy() : (widget = w)))
      .catch(() => setError(t.errors.oauth));
    return () => {
      cancelled = true;
      widget?.destroy();
    };
  }, [onLinked, t.errors.oauth, t.errors.social_taken]);
  return (
    <div className="w-full pt-2">
      <div ref={ref} />
      {error ? <Alert tone="error">{error}</Alert> : null}
    </div>
  );
}

/** Profile block: which ways of signing in are linked, link or unlink them. */
export function SignInMethods({ methods }: { methods: Methods }) {
  const { t } = useT();
  const router = useRouter();
  const [open, setOpen] = useState<null | "email" | "phone" | "telegram">(null);
  const [error, setError] = useState<string | null>(null);
  const count = [methods.email, methods.google, methods.telegram, methods.phone].filter(Boolean).length;
  const refresh = () => {
    setOpen(null);
    router.refresh();
  };
  const toggle = (id: "email" | "phone" | "telegram") => setOpen(open === id ? null : id);
  const linkBtn = (id: "email" | "phone" | "telegram") => (
    <button type="button" className={buttonClass("secondary", "sm")} onClick={() => toggle(id)}>
      {t.auth.link}
    </button>
  );
  const unlinkBtn = (run: () => Promise<{ error: unknown }>) =>
    count > 1 ? (
      <button
        type="button"
        className={buttonClass("ghost", "sm")}
        onClick={async () => {
          const res = await run();
          if (res.error) setError(t.errors.unknown);
          else refresh();
        }}
      >
        {t.auth.unlink}
      </button>
    ) : (
      <span className="text-xs text-muted">{t.auth.lastMethod}</span>
    );

  return (
    <div>
      <ul className="divide-y divide-pine-600/10">
        <Row title={t.auth.emailMethod} detail={methods.email} linked={Boolean(methods.email)} action={methods.email ? null : linkBtn("email")} />
        {open === "email" ? <EmailLoginForm /> : null}
        <Row
          title={t.auth.phoneMethod}
          detail={methods.phone}
          linked={Boolean(methods.phone)}
          action={methods.phone ? null : linkBtn("phone")}
        />
        {open === "phone" ? <PhoneLink /> : null}
        {process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME ? (
          <>
            <Row
              title={t.auth.telegramMethod}
              linked={methods.telegram}
              action={methods.telegram ? unlinkBtn(() => authClient.unlinkTelegram()) : linkBtn("telegram")}
            />
            {open === "telegram" ? <TelegramLink onLinked={refresh} /> : null}
          </>
        ) : null}
        <Row
          title={t.auth.googleMethod}
          linked={Boolean(methods.google)}
          action={
            methods.google ? (
              unlinkBtn(() => authClient.unlinkAccount({ accountId: methods.google! }))
            ) : (
              <button
                type="button"
                className={buttonClass("secondary", "sm")}
                onClick={() => authClient.linkSocial({ provider: "google", callbackURL: "/profile" })}
              >
                {t.auth.link}
              </button>
            )
          }
        />
      </ul>
      {error ? <Alert tone="error" className="mt-3">{error}</Alert> : null}
    </div>
  );
}
