"use client";

import { useEffect, useRef, useState } from "react";
import type { LandingExtra } from "@/i18n/extra/landing";
import "./landing.css";

type Strings = Pick<
  LandingExtra,
  "boxLabel" | "boxHintClosed" | "boxHintOpen" | "tagFrom" | "tagFromName" | "tagGive" | "tagGiveName" | "priceTag"
>;

type Particle = { x: number; y: number; vx: number; vy: number; r: number; c: string; t: number; life: number; rot: number; vr: number; curl: boolean };

const CONFETTI = ["#D6332A", "#14694A", "#F3901D", "#FFF6E6", "#FFFDF8"];
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * The hero: a 3D gift box that opens on click / Enter / Space (the lid hinges back, a tag rises out,
 * hole-punch confetti flies), plus two tags on twine that swing with the pointer and with scrolling.
 * All motion is imperative (one rAF loop, CSS variables) so React never re-renders per frame.
 */
export function HeroStage({ s }: { s: Strings }) {
  const [open, setOpen] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<HTMLCanvasElement>(null);
  const hangA = useRef<HTMLDivElement>(null);
  const hangB = useRef<HTMLDivElement>(null);
  const burstRef = useRef<((n: number, power: number) => void) | null>(null);
  const burstTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const box = boxRef.current;
    const cv = fxRef.current;
    const stage = stageRef.current;
    if (!box || !cv || !stage) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // ---- confetti: hole-punch chads and ribbon curls ----
    const parts: Particle[] = [];
    burstRef.current = (n, power) => {
      if (calm) return;
      const r = cv.getBoundingClientRect();
      const d = Math.min(window.devicePixelRatio || 1, 2);
      if (cv.width !== Math.round(r.width * d)) {
        cv.width = Math.round(r.width * d);
        cv.height = Math.round(r.height * d);
      }
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.3;
        const sp = (160 + Math.random() * 460) * power;
        parts.push({
          x: 0.5 * r.width,
          y: 0.5 * r.height,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          r: 2.5 + Math.random() * 4,
          c: CONFETTI[i % CONFETTI.length],
          t: 0,
          life: 1.5 + Math.random(),
          rot: Math.random() * 6,
          vr: (Math.random() - 0.5) * 14,
          curl: Math.random() < 0.2,
        });
      }
    };
    const stepConfetti = (dt: number) => {
      const ctx = cv.getContext("2d");
      if (!ctx) return;
      const d = cv.width / Math.max(1, cv.getBoundingClientRect().width);
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.t += dt;
        if (p.t > p.life) {
          parts.splice(i, 1);
          continue;
        }
        p.vy += 980 * dt;
        p.vx *= 0.985;
        p.vy *= 0.992;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        ctx.globalAlpha = clamp((p.life - p.t) * 2.5, 0, 1);
        if (p.curl) {
          ctx.strokeStyle = p.c;
          ctx.lineWidth = 3;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 2, p.rot, p.rot + 2.6);
          ctx.stroke();
        } else {
          ctx.fillStyle = p.c;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.r, Math.max(0.6, p.r * Math.abs(Math.cos(p.rot))), p.rot * 0.3, 0, 6.3);
          ctx.fill();
        }
      }
    };

    // Reduced motion: the box rests at its resting angle, tags hang still, no loop.
    if (calm) return () => void (burstRef.current = null);

    // ---- pendulums: everything that hangs on twine ----
    const pends = [hangA.current, hangB.current]
      .filter((el): el is HTMLDivElement => !!el)
      .map((el, i) => ({ el, a: 0, v: 0, ph: i * 1.7 }));
    let wind = 0;
    let wx = 0;
    let wy = 0;
    let lastY = window.scrollY;
    let ry = -34;
    let rx = -22;
    let tRy = -34;
    let tRx = -22;
    let lastMove = -1e9;
    let visible = true;
    let raf = 0;

    const onMove = (e: PointerEvent) => {
      tRy = -34 + (e.clientX / window.innerWidth - 0.5) * 50;
      tRx = -22 - (e.clientY / window.innerHeight - 0.5) * 16;
      lastMove = performance.now();
      wind += e.movementX || 0;
      wx = e.clientX;
      wy = e.clientY;
    };
    const onScroll = () => {
      const dy = window.scrollY - lastY;
      lastY = window.scrollY;
      for (const p of pends) p.v += clamp(dy, -60, 60) * 0.012;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    const io = new IntersectionObserver(([e]) => (visible = !!e?.isIntersecting), { rootMargin: "120px" });
    io.observe(stage);

    let prev = performance.now();
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.033, (t - prev) / 1000);
      prev = t;
      if (!visible && !parts.length) return;
      if (t - lastMove > 2500) {
        tRy = -34 + Math.sin(t / 1700) * 16;
        tRx = -22 + Math.sin(t / 2300) * 3;
      }
      ry += (tRy - ry) * 0.07;
      rx += (tRx - rx) * 0.07;
      box.style.setProperty("--ry", ry.toFixed(2) + "deg");
      box.style.setProperty("--rx", rx.toFixed(2) + "deg");
      const gust = Math.abs(wind) > 0.5;
      for (const p of pends) {
        if (gust) {
          const r = p.el.getBoundingClientRect();
          const d = Math.hypot(r.left + r.width / 2 - wx, r.top + r.height / 2 - wy);
          p.v += wind * 0.0011 * Math.max(0, 1 - d / 280);
        }
        p.v += -34 * Math.sin(p.a) * dt + Math.sin(t * 0.0011 + p.ph) * 0.3 * dt;
        p.v *= Math.pow(0.4, dt);
        p.a = clamp(p.a + p.v * dt, -1.1, 1.1);
        p.el.style.transform = `rotate(${p.a.toFixed(4)}rad)`;
      }
      wind *= 0.6;
      if (parts.length) stepConfetti(dt);
      else if (cv.width) cv.getContext("2d")?.clearRect(0, 0, cv.width, cv.height);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("scroll", onScroll);
      burstRef.current = null;
    };
  }, []);

  useEffect(() => () => window.clearTimeout(burstTimer.current), []);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next) {
      window.clearTimeout(burstTimer.current);
      burstTimer.current = window.setTimeout(() => burstRef.current?.(110, 1.15), 260);
    }
  }

  return (
    <>
      <div ref={hangA} className="lp-hang" style={{ left: "55%" }} aria-hidden>
        <div className="twine" style={{ height: 64 }} />
        <div className="lp-tagw">
          <div className="tag lp-tag">
            <span className="lp-mono block">{s.tagFrom}</span>
            <div className="lp-hand">{s.tagFromName}</div>
          </div>
        </div>
      </div>
      <div ref={hangB} className="lp-hang" style={{ left: "calc(100% - 140px)" }} aria-hidden>
        <div className="twine" style={{ height: 120 }} />
        <div className="lp-tagw">
          <div className="lp-rtag">
            <span>{s.priceTag}</span>
          </div>
        </div>
      </div>

      <div ref={stageRef} className="lp-stage">
        <div className="lp-shadow" />
        <div className="lp-floaty">
          <div
            ref={boxRef}
            className={open ? "lp-box lp-open" : "lp-box"}
            role="button"
            tabIndex={0}
            aria-pressed={open}
            aria-label={s.boxLabel}
            onClick={toggle}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                toggle();
              }
            }}
          >
            <div className="lp-f lp-bk" />
            <div className="lp-f lp-lf" />
            <div className="lp-inside" />
            <div className="lp-surprise">
              <div className="lp-bb">
                <div className="lp-tagw">
                  <div className="tag lp-tag">
                    <span className="lp-mono block">{s.tagGive}</span>
                    <span className="lp-hand">{s.tagGiveName}</span>
                  </div>
                </div>
              </div>
            </div>
            <div className="lp-f lp-rt" />
            <div className="lp-f lp-fr" />
            <div className="lp-lid">
              <div className="lp-l lp-bk" />
              <div className="lp-l lp-lf" />
              <div className="lp-l lp-rt" />
              <div className="lp-l lp-fr" />
              <div className="lp-l lp-tp">
                <i />
              </div>
              <svg className="lp-bow lp-b1" aria-hidden>
                <use href="#lp-bow" />
              </svg>
              <svg className="lp-bow lp-b2" aria-hidden>
                <use href="#lp-bow" />
              </svg>
            </div>
          </div>
        </div>
        <div className="lp-hint" aria-live="polite">
          <span>{open ? s.boxHintOpen : s.boxHintClosed}</span>
          <svg viewBox="0 0 44 30" aria-hidden>
            <path d="M2 6c14-5 30 2 34 20" />
            <path d="M27 20l9 6 4-11" />
          </svg>
        </div>
        <canvas ref={fxRef} className="lp-fx" aria-hidden />
      </div>
    </>
  );
}
