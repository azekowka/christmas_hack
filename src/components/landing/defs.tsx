/** Shared SVG symbol: the satin bow. Colours come from --b1 (loops), --b2 (tails, inner loops), --b3 (knot). Render once per page. */
export function BowDefs() {
  return (
    <svg width="0" height="0" aria-hidden className="absolute">
      <defs>
        <symbol id="lp-bow" viewBox="0 0 160 100">
          <path d="M74 64L50 99l15-5 7 6 12-32zM86 64l24 35-15-5-7 6-12-32z" fill="var(--b2)" />
          <path d="M80 62C58 18 12 8 11 40c-1 27 45 30 69 22z" fill="var(--b1)" />
          <path d="M80 62c22-44 68-54 69-22 1 27-45 30-69 22z" fill="var(--b1)" />
          <path d="M80 62C62 40 36 32 30 45c-5 12 26 19 50 17z" fill="var(--b2)" />
          <path d="M80 62c18-22 44-30 50-17 5 12-26 19-50 17z" fill="var(--b2)" />
          <rect x="67" y="49" width="26" height="26" rx="8" fill="var(--b3)" />
        </symbol>
      </defs>
    </svg>
  );
}
