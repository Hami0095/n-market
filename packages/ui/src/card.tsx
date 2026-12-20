import type { ReactNode } from "react";

export function Card({ children }: { children: ReactNode }) {
  return <section className="ui-card">{children}</section>;
}
