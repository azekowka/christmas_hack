"use client";

/**
 * Sign-in forms. Every call goes through authClient → /api/auth (HTTP), so
 * Better Auth's rate limits, origin check and sentinel apply. Calling
 * auth.api from Server Actions would bypass all three.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SubmitButton } from "@/components/client-ui";
import { Alert, Field, Input, buttonClass } from "@/components/ui";
import { fmt, type Dictionary } from "@/i18n";
import { useT } from "@/i18n/client";
import { authClient } from "@/lib/auth/client";
import { authErrorKey } from "@/lib/auth/errors";
import { isAllowedPhone, normalizePhone } from "@/lib/phone";

const RESEND_SECONDS = 60;
/** After any sign-in: a full page load (it is a route handler that sets a cookie) — /auth/after copies the profile language to this browser, then goes to `next`. */
const afterUrl = (next?: string) => `/auth/after${next ? `?next=${encodeURIComponent(next)}` : ""}`;
export const errorText = (t: Dictionary, error: unknown) =>
  (t.errors as Record<string, string>)[authErrorKey(error)] ?? t.errors.unknown;
const field = (fd: FormData, name: string) => String(fd.get(name) ?? "").trim();
const withNext = (path: string, next?: string) => (next ? `${path}?next=${encodeURIComponent(next)}` : path);
const linkClass = "font-bold text-berry-600 underline-offset-4 hover:underline";

function EmailLoginForm({ next }: { next?: string }) {
  const { t } = useT();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      action={async (fd) => {
        const res = await authClient.signIn.email({
          email: field(fd, "email").toLowerCase(),
          password: String(fd.get("password") ?? ""),
        });
        if (res.error) setError(errorText(t, res.error));
        else window.location.assign(afterUrl(next));
      }}
      className="space-y-4"
    >
      <Field label={t.auth.email} htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required />
      </Field>
      <Field label={t.auth.password} htmlFor="password">
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      {error ? <Alert tone="error">{error}</Alert> : null}
      <SubmitButton className="w-full" size="lg">
        {t.auth.submitLogin}
      </SubmitButton>
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <Link href="/forgot-password" className="font-semibold text-pine-700 underline-offset-4 hover:underline">
          {t.auth.forgot}
        </Link>
        <span className="text-muted">
          {t.auth.noAccount}{" "}
          <Link href={withNext("/register", next)} className={linkClass}>
            {t.auth.toRegister}
          </Link>
        </span>
      </div>
    </form>
  );
}

/** Phone sign-in: number → code delivered in Telegram → signed in (account created on first use). */
function PhoneForm({ next }: { next?: string }) {
  const { t } = useT();
  const [phone, setPhone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (seconds <= 0) return;
    const id = window.setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => window.clearTimeout(id);
  }, [seconds]);

  async function send(raw: string) {
    const normalized = normalizePhone(raw);
    if (!normalized || !isAllowedPhone(normalized)) return setError(t.errors.phone_invalid);
    const res = await authClient.phoneNumber.sendOtp({ phoneNumber: normalized });
    if (res.error) return setError(errorText(t, res.error));
    setError(null);
    setPhone(normalized);
    setSeconds(RESEND_SECONDS);
  }

  if (!phone) {
    return (
      <form action={(fd) => send(field(fd, "phone"))} className="space-y-4">
        <Field label={t.auth.phone} htmlFor="phone" hint={t.auth.phoneHint}>
          <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder={t.auth.phonePlaceholder} required />
        </Field>
        {error ? <Alert tone="error">{error}</Alert> : null}
        <SubmitButton className="w-full" size="lg">
          {t.auth.getCode}
        </SubmitButton>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <form
        action={async (fd) => {
          const res = await authClient.phoneNumber.verify({ phoneNumber: phone, code: field(fd, "code").replace(/\D/g, "") });
          if (res.error) setError(errorText(t, res.error));
          else window.location.assign(afterUrl(next));
        }}
        className="space-y-4"
      >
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
        {error ? <Alert tone="error">{error}</Alert> : null}
        <SubmitButton className="w-full" size="lg">
          {t.auth.verifyCode}
        </SubmitButton>
      </form>
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <button
          type="button"
          disabled={seconds > 0}
          onClick={() => send(phone)}
          className="font-semibold text-pine-700 underline-offset-4 hover:underline disabled:text-muted disabled:no-underline"
        >
          {seconds > 0 ? fmt(t.auth.resendIn, { seconds }) : t.auth.resend}
        </button>
        <button
          type="button"
          onClick={() => {
            setPhone(null);
            setError(null);
          }}
          className="font-semibold text-pine-700 hover:underline"
        >
          {t.auth.changeNumber}
        </button>
      </div>
    </div>
  );
}

type TelegramData = Parameters<typeof authClient.signInWithTelegram>[0];

/** Telegram Login Widget, drawn by Telegram inside the container. Used for sign-in and for linking. */
export function TelegramWidget({
  onAuth,
  size = "large",
}: {
  /** Returns an error message to show, or null on success. */
  onAuth: (data: TelegramData) => Promise<string | null>;
  size?: "large" | "medium";
}) {
  const { t } = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const onAuthRef = useRef(onAuth);
  useEffect(() => {
    onAuthRef.current = onAuth;
  });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let widget: { destroy: () => void } | null = null;
    let cancelled = false;
    void authClient
      .initTelegramWidget(el, { size, cornerRadius: 14 }, async (data) => setError(await onAuthRef.current(data)))
      .then((w) => {
        if (cancelled) w.destroy();
        else widget = w;
      })
      .catch(() => setError(t.errors.oauth));
    return () => {
      cancelled = true;
      widget?.destroy();
    };
  }, [size, t.errors.oauth]);

  return (
    <div className="space-y-2">
      <div ref={ref} className="flex min-h-11 justify-center" aria-label={t.auth.withTelegram} />
      {error ? <Alert tone="error">{error}</Alert> : null}
    </div>
  );
}

/** Sign-in through the Telegram bot: open t.me link, press Start, the page picks the session up. */
function TelegramBotButton({ next }: { next?: string }) {
  const { t } = useT();
  const [state, setState] = useState<"idle" | "starting" | "waiting">("idle");
  const [link, setLink] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!secret) return;
    const stop = Date.now() + 5 * 60_000;
    let busy = false;
    const timer = setInterval(async () => {
      if (busy) return;
      if (Date.now() > stop) {
        clearInterval(timer);
        setState("idle");
        setSecret(null);
        return setError(t.auth.botExpired);
      }
      busy = true;
      try {
        const res = await fetch("/api/telegram/poll", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ secret }),
        });
        const body = (await res.json().catch(() => ({}))) as { status?: string };
        if (body.status === "ok") {
          clearInterval(timer);
          window.location.assign(afterUrl(next));
        } else if (body.status === "expired" || body.status === "error") {
          clearInterval(timer);
          setState("idle");
          setSecret(null);
          setError(t.auth.botExpired);
        }
      } finally {
        busy = false;
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [secret, next, t]);

  async function start() {
    setError(null);
    setState("starting");
    const res = await fetch("/api/telegram/start", { method: "POST" }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { secret?: string; url?: string; error?: string } | null;
    if (!res?.ok || !body?.secret || !body.url) {
      setState("idle");
      return setError(body?.error === "rate_limited" ? t.errors.rate_limited : t.errors.unknown);
    }
    setLink(body.url);
    setSecret(body.secret);
    setState("waiting");
    window.open(body.url, "_blank", "noopener");
  }

  return (
    <div className="space-y-2">
      <button type="button" className={buttonClass("secondary", "lg", "w-full")} onClick={start} disabled={state !== "idle"}>
        {t.auth.withTelegramBot}
      </button>
      {state === "waiting" && link ? (
        <p className="text-center text-sm text-muted">
          {t.auth.botWaiting}{" "}
          <a href={link} target="_blank" rel="noopener noreferrer" className={linkClass}>
            {t.auth.botOpen}
          </a>
        </p>
      ) : null}
      {error ? <Alert tone="error">{error}</Alert> : null}
    </div>
  );
}

/** "or continue with…" under the main form. */
function SocialButtons({ next, google }: { next?: string; google: boolean }) {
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
      {google ? (
        <button
          type="button"
          className={buttonClass("secondary", "lg", "w-full")}
          onClick={() =>
            authClient.signIn.social({ provider: "google", callbackURL: afterUrl(next), errorCallbackURL: "/login?error=oauth" })
          }
        >
          <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
            <path fill="#4285F4" d="M22.5 12.2c0-.8-.1-1.5-.2-2.2H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.7h3.5c2.1-1.9 3.3-4.7 3.3-8.1z" />
            <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.5-2.7c-1 .7-2.3 1.1-3.8 1.1-2.9 0-5.4-2-6.3-4.6H2.1v2.8A11 11 0 0 0 12 23z" />
            <path fill="#FBBC05" d="M5.7 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.1a11 11 0 0 0 0 9.8l3.6-2.8z" />
            <path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.3 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.6 2.8C6.6 7.4 9.1 5.4 12 5.4z" />
          </svg>
          {t.auth.withGoogle}
        </button>
      ) : null}
      {telegram ? <TelegramBotButton next={next} /> : null}
      {telegram ? (
        <TelegramWidget
          onAuth={async (data) => {
            const res = await authClient.signInWithTelegram(data);
            if (res.error) return errorText(t, res.error);
            window.location.assign(afterUrl(next));
            return null;
          }}
        />
      ) : null}
    </div>
  );
}

/** Sign-in: e-mail + password or phone (code in Telegram), plus Google and Telegram. */
export function LoginForm({ next, google, phone }: { next?: string; google: boolean; phone: boolean }) {
  const { t } = useT();
  const [tab, setTab] = useState<"email" | "phone">("email");
  return (
    <div>
      {phone ? (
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
      ) : null}
      {tab === "email" || !phone ? <EmailLoginForm next={next} /> : <PhoneForm next={next} />}
      <SocialButtons next={next} google={google} />
    </div>
  );
}

export function RegisterForm({ next, google }: { next?: string; google: boolean }) {
  const { t, locale } = useT();
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  if (sentTo) {
    return (
      <Alert tone="success">
        <p className="font-bold">{t.auth.checkEmailTitle}</p>
        <p>{fmt(t.auth.checkEmailText, { email: sentTo })}</p>
      </Alert>
    );
  }

  return (
    <div>
      <form
        action={async (fd) => {
          const email = field(fd, "email").toLowerCase();
          // e-mail format, length and the password rule are enforced again by Better Auth
          const res = await authClient.signUp.email({
            name: field(fd, "name").slice(0, 60),
            email,
            password: String(fd.get("password") ?? ""),
            locale,
            callbackURL: afterUrl(next),
          });
          if (res.error) setError(errorText(t, res.error));
          else if (res.data?.token) window.location.assign(afterUrl(next));
          else setSentTo(email); // same answer for new and existing addresses (no user enumeration)
        }}
        className="space-y-4"
      >
        <Field label={t.auth.name} htmlFor="name" hint={t.auth.nameHint}>
          <Input id="name" name="name" autoComplete="given-name" placeholder={t.auth.namePlaceholder} maxLength={60} required />
        </Field>
        <Field label={t.auth.email} htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required />
        </Field>
        <Field label={t.auth.password} htmlFor="password" hint={t.auth.passwordHint}>
          <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required />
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
        {error ? <Alert tone="error">{error}</Alert> : null}
        <SubmitButton className="w-full" size="lg">
          {t.auth.submitRegister}
        </SubmitButton>
        <p className="text-center text-sm text-muted">
          {t.auth.haveAccount}{" "}
          <Link href={withNext("/login", next)} className={linkClass}>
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
  const [sent, setSent] = useState(false);
  if (sent) return <Alert tone="success">{t.auth.forgotSent}</Alert>;
  return (
    <form
      action={async (fd) => {
        // Better Auth answers the same whether or not the account exists
        await authClient.requestPasswordReset({ email: field(fd, "email").toLowerCase(), redirectTo: "/reset-password" });
        setSent(true);
      }}
      className="space-y-4"
    >
      <Field label={t.auth.email} htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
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
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      action={async (fd) => {
        const res = await authClient.resetPassword({ newPassword: String(fd.get("password") ?? ""), token });
        if (!res.error) return router.push("/login?reset=1");
        setError(authErrorKey(res.error) === "unknown" ? t.auth.callbackError : errorText(t, res.error));
      }}
      className="space-y-4"
    >
      <Field label={t.auth.newPassword} htmlFor="password" hint={t.auth.passwordHint}>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required />
      </Field>
      {error ? <Alert tone="error">{error}</Alert> : null}
      <SubmitButton className="w-full" size="lg">
        {t.auth.resetSubmit}
      </SubmitButton>
    </form>
  );
}
