import type { ReactNode } from "react";
import "./recipient.css";

/** Santa's workshop notebook: graph paper with spiral holes. */
export function Notebook({ title, icon, children, className }: { title: ReactNode; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rc-nb ${className ?? ""}`}>
      <h2>
        {icon ? <span aria-hidden>{icon}</span> : null}
        <mark>{title}</mark>
      </h2>
      {children}
    </section>
  );
}
