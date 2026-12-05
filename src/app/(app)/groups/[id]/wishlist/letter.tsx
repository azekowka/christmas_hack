import type { CSSProperties, ReactNode } from "react";
import "./wishlist.css";

/** A hand-drawn empty checkbox (the wish is not ticked yet). */
export function WishBox() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="wl-box">
      <path d="M2.500 3c5-.600 10-.500 15 0 .500 5 .400 9.500 0 14.500-5 .500-10 .400-15 0-.500-5-.400-9.500 0-14.500z" />
    </svg>
  );
}

/** Round rubber postmark: top text, date, bottom text. */
export function Postmark({ top, date, bottom }: { top: string; date: string; bottom: string }) {
  return (
    <svg aria-hidden viewBox="0 0 92 92" className="wl-postmark">
      <g fill="none" stroke="currentColor">
        <circle cx="46" cy="46" r="34" strokeWidth="2.5" />
        <circle cx="46" cy="46" r="27" strokeWidth="1.2" />
      </g>
      <g fill="currentColor" textAnchor="middle" fontFamily="IBM Plex Mono, monospace" fontWeight="700">
        <text x="46" y="38" fontSize="6.5" letterSpacing="1">{top.toUpperCase()}</text>
        <text x="46" y="51" fontSize="11">{date}</text>
        <text x="46" y="62" fontSize="6.5" letterSpacing="1">{bottom.toUpperCase().slice(0, 14)}</text>
      </g>
    </svg>
  );
}

/** Lined letter paper with a paper clip, a postmark and a bit of tape. */
export function LetterSheet({
  children,
  postmark,
  rotate = 0.8,
  className,
}: {
  children: ReactNode;
  postmark?: ReactNode;
  rotate?: number;
  className?: string;
}) {
  return (
    <div className={`wl-paper ${className ?? ""}`} style={{ transform: `rotate(${rotate}deg)` } as CSSProperties}>
      <svg aria-hidden viewBox="0 0 24 60" className="wl-clip">
        <path d="M7 6v38a6 6 0 0 0 12 0V12a4 4 0 0 0-8 0v28" fill="none" stroke="#8b8e96" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
      {postmark}
      <i aria-hidden className="tape tape-green" />
      <div className="letter">{children}</div>
    </div>
  );
}
