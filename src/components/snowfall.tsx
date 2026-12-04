/**
 * Decorative CSS-only snowfall. Deterministic positions (no Math.random)
 * so server and client markup match. Hidden for prefers-reduced-motion.
 */
const FLAKES = Array.from({ length: 28 }, (_, i) => ({
  left: (i * 37) % 100,
  size: 4 + ((i * 7) % 6),
  duration: 9 + ((i * 13) % 12),
  delay: -((i * 17) % 20),
  sway: 2 + ((i * 5) % 4),
  opacity: 0.35 + ((i * 11) % 50) / 100,
}));

export function Snowfall() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="snowflake absolute top-0 block animate-fall"
          style={{
            left: `${f.left}%`,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
          }}
        >
          <span
            className="block animate-sway rounded-full bg-white"
            style={{
              width: f.size,
              height: f.size,
              opacity: f.opacity,
              animationDuration: `${f.sway}s`,
              filter: "blur(0.5px)",
            }}
          />
        </span>
      ))}
    </div>
  );
}
