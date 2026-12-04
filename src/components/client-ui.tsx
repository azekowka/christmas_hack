"use client";

import { Check, Copy, Share2 } from "lucide-react";
import { useState, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { toIntlLocale } from "@/i18n";
import { useT } from "@/i18n/client";
import { buttonClass } from "./ui";

type Variant = Parameters<typeof buttonClass>[0];
type Size = Parameters<typeof buttonClass>[1];

/** Submit button that shows a spinner while its form's action runs. */
export function SubmitButton({
  children,
  variant,
  size,
  className,
  confirm,
  onClick,
  disabled,
  pending: pendingProp = false,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: Size; confirm?: string; pending?: boolean }) {
  const { pending: nativePending } = useFormStatus();
  const pending = nativePending || pendingProp;
  return (
    <button
      type="submit"
      {...props}
      disabled={pending || disabled}
      aria-busy={pending}
      className={buttonClass(variant, size, className)}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) {
          e.preventDefault();
          return;
        }
        onClick?.(e);
      }}
    >
      {pending ? (
        <span
          aria-hidden
          className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : null}
      {children}
    </button>
  );
}

export function CopyButton({ value, label, className }: { value: string; label?: ReactNode; className?: string }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={buttonClass("secondary", "sm", className)}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
        } catch {
          const ta = document.createElement("textarea");
          ta.value = value;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }}
    >
      {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
      {copied ? t.common.copied : (label ?? t.common.copy)}
    </button>
  );
}

export function ShareButton({ url, text, className }: { url: string; text: string; className?: string }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={buttonClass("primary", "sm", className)}
      onClick={async () => {
        if (navigator.share) {
          try {
            await navigator.share({ title: t.brand, text, url });
            return;
          } catch {
            /* user cancelled or unsupported — fall back to copying */
          }
        }
        await navigator.clipboard?.writeText(`${text}\n${url}`).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }}
    >
      {copied ? <Check className="size-4" /> : <Share2 className="size-4" />}
      {copied ? t.common.copied : t.common.share}
    </button>
  );
}

/** Puts the browser's time zone into a hidden field (used when creating a group). */
const noopSubscribe = () => () => {};

export function useBrowserTimeZone(fallback = "Asia/Almaty") {
  return useSyncExternalStore(
    noopSubscribe,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || fallback,
    () => fallback,
  );
}

export function TimezoneInput({ name = "timezone" }: { name?: string }) {
  const tz = useBrowserTimeZone();
  return <input type="hidden" name={name} value={tz} />;
}

/**
 * A moment in time in the viewer's own time zone. Rendered only in the
 * browser (the server does not know the viewer's zone), so there is no
 * hydration mismatch.
 */
export function LocalTime({ iso, withDate = false }: { iso: string; withDate?: boolean }) {
  const { locale } = useT();
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  if (!hydrated) return <time dateTime={iso} />;
  const d = new Date(iso);
  const opts: Intl.DateTimeFormatOptions = withDate
    ? { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }
    : { hour: "2-digit", minute: "2-digit" };
  return <time dateTime={iso}>{new Intl.DateTimeFormat(toIntlLocale(locale), opts).format(d)}</time>;
}
