import type { HTMLAttributes } from "react";
import { cn } from "./lib/cn";

/**
 * Loading placeholder. Always give it the same dimensions as the content it
 * stands in for, so swapping in real content causes no layout shift.
 */
export function Skeleton({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "motion-safe:animate-pulse rounded-md bg-neutral-200/70",
        className,
      )}
      {...props}
    />
  );
}

/** Announces that a region is loading, for screen reader users. */
export function LoadingRegion({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
