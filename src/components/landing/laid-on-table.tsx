"use client";

import { useEffect, useRef, type ReactNode } from "react";
import "./landing.css";

/**
 * Objects below the fold are "laid on the table" when they scroll into view.
 * Server markup is fully visible; this only arms elements that start below the viewport,
 * so there is no flash and no hydration difference. Mark elements with className="lp-rv".
 */
export function LaidOnTable({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("lp-in");
            io.unobserve(e.target);
          }
        }),
      { threshold: 0.12 },
    );
    root.querySelectorAll<HTMLElement>(".lp-rv").forEach((el) => {
      if (el.getBoundingClientRect().top < window.innerHeight * 0.95) return;
      el.classList.add("lp-arm");
      io.observe(el);
    });
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
