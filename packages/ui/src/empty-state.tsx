import type { ReactNode } from "react";
import { cn } from "./lib/cn";

export interface EmptyStateProps {
  /** Decorative glyph. Rendered in a lime-tinted frame. */
  icon?: ReactNode;
  title: string;
  description?: string;
  /** Primary and secondary actions. */
  action?: ReactNode;
  /** Extra guidance, e.g. a list of what the seller could do next. */
  children?: ReactNode;
  className?: string;
  /** `page` for full-page empties, `inline` inside a card or panel. */
  variant?: "page" | "inline";
}

/**
 * Carefully designed empty state.
 *
 * Every empty state names what is missing, explains why in one line, and
 * offers the next action — never a bare "No results".
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  children,
  className,
  variant = "page",
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center text-center",
        variant === "page"
          ? "rounded-xl border border-ink/20 bg-lilac/30 px-6 py-16 sm:py-20"
          : "px-4 py-10",
        className,
      )}
    >
      {icon ? (
        <div
          aria-hidden="true"
          className="mb-5 grid h-14 w-14 place-items-center -rotate-6 rounded-lg border-2 border-ink bg-lime shadow-raised text-ink"
        >
          {icon}
        </div>
      ) : null}
      <h3 className="text-title font-bold tracking-[-0.05em] text-balance">
        {title}
      </h3>
      {description ? (
        <p className="mt-2 max-w-md text-sm leading-relaxed text-neutral-500 text-pretty">
          {description}
        </p>
      ) : null}
      {children ? <div className="mt-5">{children}</div> : null}
      {action ? (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {action}
        </div>
      ) : null}
    </div>
  );
}
