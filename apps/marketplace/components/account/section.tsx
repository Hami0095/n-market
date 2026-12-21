import { cn } from "@marketplace/ui";
import type { ReactNode } from "react";

/**
 * Content panel for one account section.
 *
 * Forms are constrained to a readable measure rather than stretching across a
 * desktop viewport.
 */
export function SectionPanel({
  title,
  description,
  actions,
  children,
  className,
  narrow,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Constrain the body to form width. */
  narrow?: boolean;
}) {
  return (
    <section
      className={cn(
        "rounded-lg border border-neutral-200 bg-surface",
        className,
      )}
    >
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-200 px-5 py-4">
        <div>
          <h2 className="text-sm font-medium">{title}</h2>
          {description ? (
            <p className="mt-0.5 text-xs leading-relaxed text-neutral-500">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex items-center gap-2">{actions}</div>
        ) : null}
      </header>
      <div className={cn("px-5 py-5", narrow && "max-w-xl")}>{children}</div>
    </section>
  );
}

/** Inline status line used for save confirmations and failures. */
export function StatusLine({
  tone,
  children,
}: {
  tone: "success" | "error" | "info";
  children: ReactNode;
}) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "text-xs",
        tone === "success" && "text-success",
        tone === "error" && "text-danger",
        tone === "info" && "text-neutral-500",
      )}
    >
      {children}
    </p>
  );
}
