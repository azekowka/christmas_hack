import clsx from "clsx";
import {
  BookOpen,
  Coffee,
  Dumbbell,
  Flower2,
  Gamepad2,
  Gem,
  Gift,
  Headphones,
  Lamp,
  Palette,
  Ticket,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import { wrapFor } from "@/components/ui";
import "./swipe.css";

/** One lucide icon per gift category: the cards in the bank have no photos. */
const ICONS: Record<string, LucideIcon> = {
  tech: Headphones,
  books: BookOpen,
  home: Lamp,
  care: Flower2,
  food: Coffee,
  hobby: Palette,
  sport: Dumbbell,
  experience: Ticket,
  style: Gem,
  fun: Gamepad2,
};

/** The colour of the round plate under the icon, per category. */
const PLATES: Record<string, string> = {
  tech: "#0e4f38",
  books: "#a9241d",
  home: "#8c6233",
  care: "#c22c24",
  food: "#c96a0a",
  hobby: "#14694a",
  sport: "#d6332a",
  experience: "#0e4f38",
  style: "#2b1d12",
  fun: "#c96a0a",
};

export function CategoryIcon({ category, className }: { category: string; className?: string }) {
  const Icon = ICONS[category] ?? Gift;
  return <Icon aria-hidden className={className} strokeWidth={1.8} />;
}

export function giftArtStyle(seed: string, category: string): CSSProperties {
  return {
    "--w": `var(--w-${wrapFor(seed).wrap})`,
    "--pc": PLATES[category] ?? "#a9241d",
  } as CSSProperties;
}

/** A small square of wrapping paper with the category icon on a plate (for lists). */
export function GiftSwatch({
  seed,
  category,
  size = 44,
  className,
}: {
  seed: string;
  category: string;
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={clsx("sw-sw", className)}
      style={{ ...giftArtStyle(seed, category), "--s": `${size}px` } as CSSProperties}
    >
      <i>
        <CategoryIcon category={category} />
      </i>
    </span>
  );
}
