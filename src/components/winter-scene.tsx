const TREES: [x: number, base: number, h: number][] = [
  [90, 250, 70], [130, 262, 96], [178, 258, 60], [930, 250, 84], [980, 262, 110], [1040, 255, 66], [1108, 266, 80],
];

function Tree({ x, base, h }: { x: number; base: number; h: number }) {
  const w = h * 0.62;
  return (
    <g>
      <path d={`M${x} ${base - h} L${x + w / 2} ${base} L${x - w / 2} ${base} Z`} fill="#2d5ba3" />
      <path d={`M${x} ${base - h} L${x + w * 0.18} ${base - h * 0.64} L${x - w * 0.18} ${base - h * 0.64} Z`} fill="#fff" />
      <rect x={x - 3} y={base} width={6} height={10} rx={2} fill="#1d3f78" />
    </g>
  );
}

/** Decorative snowy hills for the landing hero. */
export function WinterScene({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 1200 360" aria-hidden className={className}>
      <path d="M0 230 C 180 170 330 200 470 215 C 640 232 760 160 920 175 C 1050 188 1130 215 1200 205 V360 H0Z" fill="#cde2fc" />
      {TREES.map(([x, base, h]) => (
        <Tree key={x} x={x} base={base} h={h} />
      ))}
      <path d="M0 268 C 220 238 420 286 640 270 C 860 254 1000 236 1200 262 V360 H0Z" fill="#eaf3ff" />
      <path d="M0 300 C 260 280 520 318 760 304 C 960 292 1080 286 1200 296 V360 H0Z" fill="#fff" />
      {/* gift resting in the snow */}
      <g transform="translate(560 236)">
        <rect x="0" y="16" width="64" height="48" rx="6" fill="#ff6960" />
        <rect x="-4" y="6" width="72" height="16" rx="5" fill="#eb4f46" />
        <rect x="27" y="6" width="10" height="58" fill="#ffcb5c" />
        <path d="M32 6 C 18 -12 2 2 22 6 M32 6 C 46 -12 62 2 42 6" stroke="#ffcb5c" strokeWidth="6" fill="none" strokeLinecap="round" />
        <path d="M-6 62 C 14 56 50 56 70 62 L70 70 L-6 70 Z" fill="#fff" />
      </g>
    </svg>
  );
}
