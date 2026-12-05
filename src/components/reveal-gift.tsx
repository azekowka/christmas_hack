"use client";

import { useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { Bow } from "@/components/ui";
import { useT } from "@/i18n/client";
import "./reveal-gift.css";

const CONFETTI = [
  { dx: "-90px", dy: "-70px", r: "-200deg", c: "#ff6960" },
  { dx: "-60px", dy: "-110px", r: "160deg", c: "#ffcb5c" },
  { dx: "-15px", dy: "-125px", r: "-120deg", c: "#fffdf8" },
  { dx: "30px", dy: "-115px", r: "220deg", c: "#ff6960" },
  { dx: "70px", dy: "-90px", r: "-160deg", c: "#ffcb5c" },
  { dx: "95px", dy: "-40px", r: "140deg", c: "#fffdf8" },
  { dx: "-100px", dy: "-25px", r: "180deg", c: "#2f9e7a" },
  { dx: "55px", dy: "-130px", r: "-240deg", c: "#2f9e7a" },
];

const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
};

/**
 * The recipient's Santa has revealed themselves: a wrapped gift that opens
 * on tap — lid lifts off, a burst of confetti, the Santa appears. Plays once;
 * afterwards the Santa is shown straight away.
 */
export function RevealGift({ revealId, children }: { revealId: string; children: ReactNode }) {
  const { t } = useT();
  const key = `santa-revealed:${revealId}`;
  const seen = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(key) === "1",
    () => null,
  );
  const [opening, setOpening] = useState(false);
  const state = seen === null ? "pending" : seen ? "open" : opening ? "opening" : "closed";

  return (
    <div className="reveal relative" data-state={state}>
      <button
        type="button"
        className="reveal-gift gp-wrap"
        aria-label={t.group.unwrapLabel}
        disabled={state !== "closed"}
        onClick={() => setOpening(true)}
      >
        <span aria-hidden>
          <span className="gp-tear gp-tear-t zigb" />
          <span className="gp-tear gp-tear-b zigt" />
          <Bow className="gp-wrap-bow" />
        </span>
        <span className="reveal-hint gp-wrap-seal">{t.group.unwrapHint}</span>
      </button>

      <div
        className="reveal-santa flex flex-col items-center gap-2 text-center"
        aria-live="polite"
        onAnimationEnd={(e) => {
          if (e.target !== e.currentTarget) return;
          localStorage.setItem(key, "1");
          window.dispatchEvent(new StorageEvent("storage", { key }));
        }}
      >
        {children}
      </div>

      <span className="reveal-confetti" aria-hidden>
        {CONFETTI.map((p, i) => (
          <i
            key={i}
            style={
              { background: p.c, "--dx": p.dx, "--dy": p.dy, "--r": p.r, animationDelay: `${140 + i * 15}ms` } as CSSProperties
            }
          />
        ))}
      </span>
    </div>
  );
}
