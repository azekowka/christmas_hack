import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

/* ------------------------------------------------------------------ */
/* Buttons                                                            */
/* ------------------------------------------------------------------ */

type Variant = "primary" | "secondary" | "ghost" | "danger" | "gold";
type Size = "sm" | "md" | "lg";

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra?: string) {
  return clsx(
    "pressable inline-flex items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap",
    "disabled:cursor-not-allowed disabled:opacity-55",
    {
      primary: "bg-berry-500 text-white shadow-[0_6px_16px_-6px_rgb(255_105_96/0.7)] hover:bg-berry-600",
      secondary: "bg-white text-pine-900 shadow-sm ring-1 ring-pine-900/10 hover:bg-pine-50",
      ghost: "text-pine-800 hover:bg-pine-900/5",
      danger: "bg-white text-berry-700 ring-1 ring-berry-500/40 hover:bg-berry-50",
      gold: "bg-gold-400 text-pine-950 shadow-[0_6px_16px_-6px_rgb(245_184_61/0.8)] hover:bg-gold-500",
    }[variant],
    { sm: "h-9 px-3.5 text-sm", md: "h-11 px-5 text-[15px]", lg: "h-13 px-7 text-base" }[size],
    extra,
  );
}

export function Button({
  variant,
  size,
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClass(variant, size, className)} {...props} />;
}

export function LinkButton({
  variant,
  size,
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}

/* ------------------------------------------------------------------ */
/* Surfaces                                                           */
/* ------------------------------------------------------------------ */

export function Card({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={clsx(
        "snowcap rounded-2xl bg-snow p-5 shadow-(--shadow-card) ring-1 ring-pine-900/5 sm:p-6",
        className,
      )}
      {...props}
    />
  );
}

export function CardTitle({
  children,
  icon,
  action,
}: {
  children: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-lg font-bold text-pine-900">
        {icon ? <span aria-hidden>{icon}</span> : null}
        {children}
      </h2>
      {action}
    </div>
  );
}

export function PageTitle({ children, subtitle }: { children: ReactNode; subtitle?: ReactNode }) {
  return (
    <div className="mb-5">
      <h1 className="text-3xl leading-tight font-extrabold text-pine-900 sm:text-4xl">{children}</h1>
      {subtitle ? <p className="mt-1 max-w-[65ch] text-muted">{subtitle}</p> : null}
    </div>
  );
}

export function Badge({
  children,
  tone = "pine",
  className,
}: {
  children: ReactNode;
  tone?: "pine" | "berry" | "gold" | "gray";
  className?: string;
}) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap",
        {
          pine: "bg-pine-100 text-pine-800",
          berry: "bg-berry-100 text-berry-700",
          gold: "bg-gold-100 text-amber-900",
          gray: "bg-pine-100 text-muted",
        }[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Alert({
  children,
  tone = "info",
  className,
}: {
  children: ReactNode;
  tone?: "info" | "error" | "success" | "warning";
  className?: string;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={clsx(
        "rounded-2xl px-4 py-3 text-sm leading-relaxed",
        {
          info: "bg-pine-50 text-pine-800 ring-1 ring-pine-600/15",
          error: "bg-berry-50 text-berry-700 ring-1 ring-berry-500/25",
          success: "bg-pine-100 text-pine-800 ring-1 ring-pine-600/25",
          warning: "bg-gold-100 text-amber-900 ring-1 ring-gold-500/40",
        }[tone],
        className,
      )}
    >
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Avatar                                                             */
/* ------------------------------------------------------------------ */

const AVATAR_COLORS = ["#ff6960", "#3a6db5", "#e09a1a", "#2f9e7a", "#7c5cd6", "#e0558c", "#1f8fb3"];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function Avatar({
  name,
  url,
  size = 40,
  className,
}: {
  name: string;
  url?: string | null;
  size?: number;
  className?: string;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  const style = { width: size, height: size, fontSize: Math.max(11, size * 0.38) };
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- tiny avatars from Storage or Google / Telegram
      <img
        src={url}
        alt={name}
        // Google / Telegram photos: don't leak our page URL to their CDNs
        referrerPolicy="no-referrer"
        width={size}
        height={size}
        className={clsx("shrink-0 rounded-full object-cover ring-2 ring-white", className)}
        style={style}
      />
    );
  }
  return (
    <span
      aria-label={name}
      role="img"
      className={clsx(
        "inline-flex shrink-0 items-center justify-center rounded-full font-extrabold text-white ring-2 ring-white",
        className,
      )}
      style={{ ...style, background: AVATAR_COLORS[hash(name) % AVATAR_COLORS.length] }}
    >
      {initials || "🎅"}
    </span>
  );
}

export function SantaAvatar({ size = 40, label = "🎅" }: { size?: number; label?: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-pine-900 ring-2 ring-white"
      style={{ width: size, height: size, fontSize: size * 0.55 }}
    >
      🎅
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Form fields                                                        */
/* ------------------------------------------------------------------ */

const inputBase =
  "w-full rounded-xl border-0 bg-white px-4 py-3 text-[16px] text-ink shadow-sm ring-1 ring-pine-900/15 " +
  "placeholder:text-muted/60 focus:ring-2 focus:ring-pine-600 focus:outline-none disabled:bg-pine-50 disabled:text-muted";

export function Field({
  label,
  hint,
  error,
  htmlFor,
  optionalLabel,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  htmlFor?: string;
  optionalLabel?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="flex items-baseline gap-2 text-sm font-semibold text-pine-900">
        {label}
        {optionalLabel ? <span className="text-xs font-normal text-muted">({optionalLabel})</span> : null}
      </label>
      {children}
      {error ? (
        <p className="text-sm text-berry-600">{error}</p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={clsx(inputBase, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={clsx(inputBase, "min-h-24 resize-y", className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={clsx(inputBase, "appearance-none pr-10", className)} {...props} />;
}

export function EmptyState({ icon, title, text, children }: { icon: string; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="py-6 text-center">
      <div className="text-5xl" aria-hidden>
        {icon}
      </div>
      <p className="mt-3 text-lg font-bold text-pine-900">{title}</p>
      {text ? <p className="mt-1 text-sm text-muted">{text}</p> : null}
      {children ? <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div> : null}
    </div>
  );
}

export function ProgressBar({
  value,
  max,
  label,
  display,
}: {
  value: number;
  max: number;
  label: string;
  display?: ReactNode;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span className="font-semibold">{label}</span>
        <span className="font-bold tabular-nums">{display ?? `${value} / ${max}`}</span>
      </div>
      <div
        className="h-2.5 overflow-hidden rounded-full bg-pine-100"
        role="progressbar"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-label={label}
      >
        <div
          className="progress-fill h-full rounded-full bg-gradient-to-r from-berry-500 to-gold-400"
          style={{ transform: `scaleX(${pct / 100})` }}
        />
      </div>
    </div>
  );
}
