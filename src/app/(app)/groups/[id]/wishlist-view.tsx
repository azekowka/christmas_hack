import { ExternalLink } from "lucide-react";
import type { ReactNode } from "react";

export type WishlistItem = { id: string; title: string; comment: string | null; url: string | null };

function safeHref(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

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
    <ul className="space-y-2">
      {items.map((item) => {
        const href = item.url ? safeHref(item.url) : null;
        return (
          <li key={item.id} className="flex items-start gap-3 rounded-2xl bg-white p-3 ring-1 ring-pine-900/10">
            <span aria-hidden className="text-xl">🎁</span>
            <div className="min-w-0 flex-1">
              <p className="font-bold break-words">{item.title}</p>
              {item.comment ? <p className="text-sm break-words text-muted">{item.comment}</p> : null}
              {href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="mt-1 inline-flex max-w-full items-center gap-1 text-sm font-semibold text-pine-700 hover:underline"
                >
                  <ExternalLink className="size-3.5 shrink-0" />
                  <span className="truncate">{linkLabel}: {new URL(href).hostname}</span>
                </a>
              ) : null}
            </div>
            {action ? action(item) : null}
          </li>
        );
      })}
    </ul>
  );
}
