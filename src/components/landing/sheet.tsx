import type { CSSProperties, ReactNode } from "react";

const at = (v: Record<string, string | number>) => v as CSSProperties;
import clsx from "clsx";
import { Bow, Label9 } from "@/components/ui";
import "./sheet.css";

/**
 * A sheet of card stock held with washi tape: the form sheet of the auth, error and privacy screens.
 * `label` is the mono caption on the header strip; `badge` replaces the little bow on its right.
 */
export function PaperSheet({
  label,
  badge,
  tilt = -0.4,
  tapes = true,
  className,
  children,
}: {
  label?: string;
  badge?: ReactNode;
  tilt?: number;
  tapes?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={clsx("lp-psheet", className)} style={at({ "--sr": `${tilt}deg` })}>
      {tapes ? (
        <>
          <i className="tape" style={at({ left: -8, top: -6, "--r": "-32deg" })} />
          <i className="tape tape-green" style={at({ right: -8, top: -6, "--r": "28deg" })} />
        </>
      ) : null}
      <div className="lp-psheet-in zigb">
        {label ? (
          <div className="lp-psheet-top">
            <Label9>{label}</Label9>
            {badge ?? <Bow className="size-5 text-berry-500" />}
          </div>
        ) : null}
        {children}
      </div>
    </section>
  );
}
