"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { SubmitButton } from "@/components/client-ui";
import { Alert, Field, Input, buttonClass } from "@/components/ui";
import { fmt } from "@/i18n";
import { useT } from "@/i18n/client";
import { authClient } from "@/lib/auth/client";
import type { ActionState } from "@/lib/errors";
import { sendPhoneCode, verifyPhoneCode } from "./actions";

const initial: ActionState = {};
const RESEND_SECONDS = 60;
const afterUrl = (next?: string) => `/auth/after${next ? `?next=${encodeURIComponent(next)}` : ""}`;

/** Phone sign-in: number → code delivered in Telegram → signed in. */
export function PhoneForm({ next }: { next?: string }) {
  const { t } = useT();
  const [sent, sendAction] = useActionState(sendPhoneCode, initial);
  const [checked, verifyAction] = useActionState(verifyPhoneCode, initial);
  const [seconds, setSeconds] = useState(0);
  const [changing, setChanging] = useState(false);
  const phone = checked.message ?? sent.message;
  const codeStep = sent.ok && !changing;

  // restart the resend timer whenever a (new) code has been sent
  useEffect(() => {
    if (!sent.ok) return;
    const id = window.setInterval(() => setSeconds((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => window.clearInterval(id);
  }, [sent]);

  if (codeStep && phone) {
    return (
      <div className="space-y-4">
        <form action={verifyAction} className="space-y-4">
          <input type="hidden" name="phone" value={phone} />
          {next ? <input type="hidden" name="next" value={next} /> : null}
          <p className="text-sm text-muted">{fmt(t.auth.codeSentTo, { phone })}</p>
          <Field label={t.auth.code} htmlFor="code">
            <Input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="••••••"
              className="text-center text-2xl tracking-[0.5em]"
              autoFocus
              required
            />
          </Field>
          {checked.error ? <Alert tone="error">{checked.error}</Alert> : null}
          <SubmitButton className="w-full" size="lg">
            {t.auth.verifyCode}
          </SubmitButton>
        </form>
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <form
            action={(fd) => {
              setSeconds(RESEND_SECONDS);
              sendAction(fd);
            }}
          >
            <input type="hidden" name="phone" value={phone} />
            <button
              type="submit"
              disabled={seconds > 0}
              className="font-semibold text-pine-700 underline-offset-4 hover:underline disabled:text-muted disabled:no-underline"
            >
              {seconds > 0 ? fmt(t.auth.resendIn, { seconds }) : t.auth.resend}
            </button>
          </form>
          <button type="button" onClick={() => setChanging(true)} className="font-semibold text-pine-700 hover:underline">
            {t.auth.changeNumber}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      action={(fd) => {
        setChanging(false);
        setSeconds(RESEND_SECONDS);
        sendAction(fd);
      }}
      className="space-y-4"
    >
      <Field label={t.auth.phone} htmlFor="phone" hint={t.auth.phoneHint}>
        <Input
          id="phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder={t.auth.phonePlaceholder}
          defaultValue={changing ? "" : undefined}
          required
        />
      </Field>
      {sent.error ? <Alert tone="error">{sent.error}</Alert> : null}
      <SubmitButton className="w-full" size="lg">
        {t.auth.getCode}
      </SubmitButton>
    </form>
  );
}

function GoogleButton({ next }: { next?: string }) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className={buttonClass("secondary", "lg", "w-full")}
      onClick={async () => {
        setBusy(true);
        await authClient.signIn.social({
          provider: "google",
          callbackURL: afterUrl(next),
          errorCallbackURL: "/login?error=oauth",
        });
        setBusy(false);
      }}
    >
      <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
        <path fill="#4285F4" d="M22.5 12.2c0-.8-.1-1.5-.2-2.2H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.7h3.5c2.1-1.9 3.3-4.7 3.3-8.1z" />
        <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.5-2.7c-1 .7-2.3 1.1-3.8 1.1-2.9 0-5.4-2-6.3-4.6H2.1v2.8A11 11 0 0 0 12 23z" />
        <path fill="#FBBC05" d="M5.7 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.1a11 11 0 0 0 0 9.8l3.6-2.8z" />
        <path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.3 1.700l3.2-3.200A11 11 0 0 0 2.100 7.100l3.600 2.800C6.600 7.400 9.100 5.400 12 5.400z" />
      </svg>
      {t.auth.withGoogle}
    </button>
  );
}

/** Telegram Login Widget: the button is drawn by Telegram inside this container. */
function TelegramButton({ next }: { next?: string }) {
  const { t } = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let widget: { destroy: () => void } | null = null;
    let cancelled = false;
    void authClient
      .initTelegramWidget(el, { size: "large", cornerRadius: 14 }, async (data) => {
        const res = await authClient.signInWithTelegram(data);
        if (res.error) setError(t.errors.oauth);
        else window.location.assign(afterUrl(next));
      })
      .then((w) => {
        if (cancelled) w.destroy();
        else widget = w;
      })
      .catch(() => setError(t.errors.oauth));
    return () => {
      cancelled = true;
      widget?.destroy();
    };
  }, [next, t.errors.oauth]);

  return (
    <div className="space-y-2">
      <div ref={ref} className="flex min-h-11 justify-center" aria-label={t.auth.withTelegram} />
      {error ? <Alert tone="error">{error}</Alert> : null}
    </div>
  );
}

/** "or continue with…" block under the main sign-in form. */
export function SocialButtons({ next, google }: { next?: string; google: boolean }) {
  const { t } = useT();
  const telegram = Boolean(process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME);
  if (!google && !telegram) return null;
  return (
    <div className="mt-6 space-y-3">
      <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-muted">
        <span className="h-px flex-1 bg-current opacity-20" />
        {t.auth.or}
        <span className="h-px flex-1 bg-current opacity-20" />
      </div>
      {google ? <GoogleButton next={next} /> : null}
      {telegram ? <TelegramButton next={next} /> : null}
    </div>
  );
}
