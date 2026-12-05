import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, CSSProperties, ReactNode } from "react";

/* ------------------------------------------------------------------ */
/* Buttons                                                            */
/* ------------------------------------------------------------------ */

type Variant = "primary" | "secondary" | "ghost" | "danger" | "gold";
type Size = "sm" | "md" | "lg";

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra?: string) {
  const flat = variant === "ghost";
  return clsx(
    "inline-flex items-center justify-center gap-2 rounded-[10px] font-display font-extrabold whitespace-nowrap",
    "disabled:cursor-not-allowed disabled:opacity-55",
    flat ? "pressable" : "key",
    {
      primary: "bg-berry-500 text-white [--key:#a9241d] hover:bg-berry-600",
      secondary: "bg-card text-pine-950 [--key:#a9824f] [--stitch:rgb(35_23_14/0.28)] hover:bg-white",
      ghost: "text-pine-800 hover:bg-pine-900/8",
      danger: "bg-card text-berry-700 [--key:#a9241d] [--stitch:rgb(169_36_29/0.4)] hover:bg-berry-50",
      gold: "bg-gold-400 text-pine-950 [--key:#c96a0a] [--stitch:rgb(35_23_14/0.3)] hover:bg-gold-500",
    }[variant],
    { sm: "h-9 px-3.5 text-sm", md: "h-11 px-5 text-[15px]", lg: "h-13 px-7 text-[17px]" }[size],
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

/** A sheet of cream card stock lying on the kraft table. */
export function Card({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={clsx("relative rounded-lg bg-card p-5 shadow-(--shadow-card) sm:p-6", className)}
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
      <h2 className="flex items-center gap-2 text-xl leading-tight font-black text-pine-950">
        {icon ? (
          <span aria-hidden className="text-berry-500 [&>svg]:size-5">
            {icon}
          </span>
        ) : null}
        {children}
      </h2>
      {action}
    </div>
  );
}

export function PageTitle({ children, subtitle }: { children: ReactNode; subtitle?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="text-[2rem] leading-[1.05] font-black text-pine-950 sm:text-[2.6rem]">{children}</h1>
      {subtitle ? <p className="mt-2 max-w-[65ch] text-pine-800">{subtitle}</p> : null}
    </div>
  );
}

/** Wordmark: the product name with a little ribbon bow. */
export function Brand({ href, name, className }: { href: string; name: string; className?: string }) {
  return (
    <Link
      href={href}
      className={clsx("inline-flex items-center gap-2 font-display text-lg font-black tracking-tight text-pine-950", className)}
    >
      <Bow className="size-[1.15em] text-berry-500" />
      {name.toLowerCase()}
    </Link>
  );
}

export function Bow({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="currentColor">
      <path d="M12 10.2C9.6 6.4 5.6 4.6 3 5.6c-1.6 2.4-.6 6.6 3.2 8.2 2 .8 4.2.2 5.8-1.4 1.6 1.6 3.8 2.2 5.8 1.4 3.8-1.6 4.8-5.8 3.2-8.2-2.6-1-6.6.8-9 4.6Z" />
      <path d="m10.6 13.8-3.2 6.4 3-.8 1.6 2.2Zm2.8 0 3.2 6.4-3-.8-1.6 2.2Z" opacity=".8" />
      <circle cx="12" cy="11.6" r="2.4" />
    </svg>
  );
}

/** Rubber stamp. `tone` picks the ink. Add `slam` to animate it landing (use once per screen). */
export function Stamp({
  children,
  sub,
  tone = "red",
  rotate = -8,
  slam,
  className,
}: {
  children: ReactNode;
  sub?: ReactNode;
  tone?: "red" | "green" | "ink";
  rotate?: number;
  slam?: boolean;
  className?: string;
}) {
  return (
    <span
      className={clsx(
        "stamp text-sm",
        { red: "text-berry-500", green: "text-fir", ink: "text-pine-800" }[tone],
        slam && "stamp-slam",
        className,
      )}
      style={{ "--r": `${rotate}deg` } as CSSProperties}
    >
      {children}
      {sub ? <small className="mt-1 font-mono text-[8px] font-medium tracking-widest">{sub}</small> : null}
    </span>
  );
}

/** Round die-cut sticker with a white ring. Give it a size via className (e.g. "size-16 text-xs"). */
export function Sticker({
  children,
  color = "var(--color-tang)",
  rotate = -6,
  className,
}: {
  children: ReactNode;
  color?: string;
  rotate?: number;
  className?: string;
}) {
  return (
    <span
      className={clsx("sticker font-display leading-none font-black", className)}
      style={{ "--c": color, "--r": `${rotate}deg` } as CSSProperties}
    >
      {children}
    </span>
  );
}

/** Small uppercase mono label, like a field name on a parcel form. */
export function Label9({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={clsx("label9", className)}>{children}</span>;
}

/** SVG filter that makes .stamp look like real ink. Rendered once in the root layout. */
export function InkDefs() {
  return (
    <svg aria-hidden width="0" height="0" className="absolute">
      <defs>
        <filter id="ink" x="-5%" y="-10%" width="110%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="1" result="d" />
          <feTurbulence type="fractalNoise" baseFrequency="0.35" numOctaves="3" seed="3" result="b" />
          <feColorMatrix in="b" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.5 1.75" result="m" />
          <feComposite in="d" in2="m" operator="in" />
        </filter>
      </defs>
    </svg>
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
        "inline-flex items-center gap-1 rounded-[5px] px-2 py-1 font-mono text-[10.5px] leading-none font-bold tracking-wider whitespace-nowrap uppercase",
        {
          pine: "bg-fir text-white",
          berry: "bg-berry-500 text-white",
          gold: "bg-gold-400 text-pine-950",
          gray: "bg-pine-100 text-pine-700 ring-1 ring-pine-900/15",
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
        "rounded-lg border-l-4 px-4 py-3 text-sm leading-relaxed",
        {
          info: "border-pine-700 bg-pine-50 text-pine-800",
          error: "border-berry-500 bg-berry-50 text-berry-700",
          success: "border-fir bg-[#e3f1e6] text-fir-dark",
          warning: "border-gold-500 bg-gold-100 text-pine-900",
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

const WRAPS = ["trees", "tang", "snow", "dots", "candy", "tartan", "zig", "conf"] as const;
const RIBBONS = ["#d6332a", "#14694a", "#f3901d", "#fffdf8", "#23170e"];
// ribbons that stay visible on each paper
const RIBBON_FOR: Record<(typeof WRAPS)[number], number[]> = {
  trees: [0, 2, 3],
  tang: [1, 4, 0],
  snow: [3, 2, 1],
  dots: [1, 0, 4],
  candy: [1, 4, 2],
  tartan: [3, 2, 4],
  zig: [0, 4, 3],
  conf: [0, 1, 4],
};

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** The wrapping paper a name always gets (stable: same name, same box everywhere). */
export function wrapFor(seed: string) {
  const h = hash(seed);
  const wrap = WRAPS[h % WRAPS.length];
  const ribbons = RIBBON_FOR[wrap];
  return { wrap, ribbon: RIBBONS[ribbons[(h >> 3) % ribbons.length]] };
}

/**
 * Gifticon: a participant shown as a gift box in their own wrapping paper.
 * `todo` draws an empty dashed outline (a gift not wrapped yet).
 */
export function Gifticon({
  seed,
  size = 40,
  letter,
  todo,
  drop,
  label,
  className,
}: {
  seed: string;
  size?: number;
  letter?: string;
  todo?: boolean;
  drop?: boolean;
  label?: string;
  className?: string;
}) {
  const { wrap, ribbon } = wrapFor(seed);
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={clsx("gi", todo && "gi-todo", drop && "gi-drop", className)}
      style={{ "--s": `${size}px`, "--w": `var(--w-${wrap})`, "--rb": ribbon } as CSSProperties}
    >
      <i />
      {letter ? <b>{letter}</b> : null}
    </span>
  );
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
        className={clsx("shrink-0 rounded-full object-cover shadow-[0_0_0_2.5px_#fffdf8,0_2px_4px_2px_rgb(60_35_10/0.25)]", className)}
        style={{ width: size, height: size }}
      />
    );
  }
  const initial = name.trim()[0]?.toUpperCase();
  return <Gifticon seed={name} label={name} size={size} letter={size >= 28 ? initial : undefined} className={className} />;
}

/** The secret Santa before the reveal: a plain kraft box with a question mark. */
export function SantaAvatar({ size = 40, label = "?" }: { size?: number; label?: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      className="gi"
      style={{ "--s": `${size}px`, "--rb": "#d6332a" } as CSSProperties}
    >
      <i />
      <b>?</b>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Form fields                                                        */
/* ------------------------------------------------------------------ */

const inputBase =
  "w-full rounded-lg border-0 bg-paper px-4 py-3 text-[16px] text-ink ring-1 ring-pine-900/30 " +
  "shadow-[inset_0_2px_0_rgb(60_35_10/0.08)] placeholder:text-muted/60 " +
  "focus:ring-2 focus:ring-fir focus:outline-none disabled:bg-pine-100 disabled:text-muted";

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
      <label htmlFor={htmlFor} className="flex items-baseline gap-2 text-sm font-bold text-pine-950">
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

/** `icon`: a lucide icon element (preferred) or a short string. */
export function EmptyState({ icon, title, text, children }: { icon: ReactNode; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="py-6 text-center">
      <div
        className="mx-auto grid size-16 place-items-center rounded-full border-2 border-dashed border-pine-900/30 text-3xl text-pine-700 [&>svg]:size-7"
        aria-hidden
      >
        {icon}
      </div>
      <p className="mt-3 font-display text-xl font-black text-pine-950">{title}</p>
      {text ? <p className="mx-auto mt-1 max-w-[42ch] text-sm text-muted">{text}</p> : null}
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
        <span className="font-mono font-bold tabular-nums">{display ?? `${value} / ${max}`}</span>
      </div>
      <div
        className="h-3 overflow-hidden rounded-[3px] bg-pine-100 shadow-[inset_0_1px_2px_rgb(60_35_10/0.3)]"
        role="progressbar"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-label={label}
      >
        <div
          className="progress-fill h-full bg-(image:--satin-h)"
          style={{ transform: `scaleX(${pct / 100})` }}
        />
      </div>
    </div>
  );
}
