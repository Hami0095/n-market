import { cn } from "@marketplace/ui";
import type { ReactNode } from "react";

/** Consistent padding for every admin section. */
export function PageBody({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn("mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-10", className)}
    >
      {children}
    </div>
  );
}
