import { ExternalLink } from "lucide-react";
import type { ReactNode } from "react";

import { formatMoney } from "@/lib/format";
import { WishBox } from "./wishlist/letter";

export type WishlistItem = {
  id: string;
  title: string;
  comment: string | null;
  url: string | null;
  image_url: string | null;
  price: number | null;
  currency: string | null;
};

function safeHref(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** The wishes as lines of a letter: write it inside a `.letter` (see LetterSheet). */
export function WishlistItems({
  items,
  linkLabel,
  action,
}: {
  items: WishlistItem[];
  linkLabel: string;
  action?: (item: WishlistItem) => ReactNode;
}) {
  return (
    <ul className="wl-lines">
      {items.map((item) => {
        const href = item.url ? safeHref(item.url) : null;
        return (
          <li key={item.id}>
            <WishBox />
            <div className="wl-body">
              <p className="wl-title">{item.title}</p>
              {item.price && item.currency ? <p className="wl-meta">≈ {formatMoney(item.price, item.currency)}</p> : null}
              {item.comment ? <p className="wl-cm">{item.comment}</p> : null}
              {href ? (
                <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="wl-link">
                  <ExternalLink className="size-3.5 shrink-0" />
                  <span>{linkLabel}: {new URL(href).hostname}</span>
                </a>
              ) : null}
            </div>
            {item.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element -- marketplace CDN only (checked in the DB)
              <img src={item.image_url} alt="" referrerPolicy="no-referrer" loading="lazy" className="wl-photo" />
            ) : null}
            {action ? <div className="wl-act">{action(item)}</div> : null}
          </li>
        );
      })}
    </ul>
  );
}
