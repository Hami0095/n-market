"use client";

import type { StoreAppearance } from "@marketplace/types";
import { cn } from "@marketplace/ui";
import type { ReactNode } from "react";
import { buildStoreTheme } from "../../lib/storefront/theme";

/**
 * Applies a seller's theme to everything inside it.
 *
 * The theme is delivered as CSS custom properties, and the properties that
 * read them carry a transition — so when a seller changes a colour, font or
 * layout in the settings preview, the storefront eases into the new look
 * instead of snapping to it.
 */
export function StorefrontShell({
  appearance,
  children,
  className,
}: {
  appearance: StoreAppearance;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      style={buildStoreTheme(appearance)}
      className={cn(
        "[--store-transition:400ms_cubic-bezier(0.22,1,0.36,1)]",
        "bg-[var(--store-bg)] text-[var(--store-fg)]",
        "font-[family-name:var(--store-font)]",
        "motion-safe:transition-[background-color,color] motion-safe:duration-400 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Headline styled by the active theme's type recipe. */
export function StoreHeading({
  as: Tag = "h2",
  children,
  className,
}: {
  as?: "h1" | "h2" | "h3";
  children: ReactNode;
  className?: string;
}) {
  return (
    <Tag
      className={cn(
        "text-[var(--store-fg)]",
        "tracking-[var(--store-tracking)]",
        "font-[weight:var(--store-heading-weight)]",
        "[text-transform:var(--store-heading-transform)]",
        "motion-safe:transition-[letter-spacing,font-weight,color] motion-safe:duration-300",
        Tag === "h1"
          ? "text-headline"
          : Tag === "h2"
            ? "text-title"
            : "text-base",
        className,
      )}
    >
      {children}
    </Tag>
  );
}

/** Surface panel that follows the theme's radius, border and shadow. */
export function StoreSurface({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "bg-[var(--store-surface)] text-[var(--store-fg)]",
        "border border-[var(--store-border)]",
        "rounded-[var(--store-radius)] shadow-[var(--store-shadow)]",
        "motion-safe:transition-[background-color,border-color,border-radius,box-shadow] motion-safe:duration-400 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Primary action in the seller's own brand colour. */
export function StoreButton({
  children,
  className,
  variant = "primary",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "outline";
}) {
  return (
    <button
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 px-5 text-sm font-medium",
        "rounded-[var(--store-radius)]",
        "motion-safe:transition-[background-color,color,border-color,transform,border-radius] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]",
        "motion-safe:active:scale-[0.985]",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--store-fg)]",
        "disabled:pointer-events-none disabled:opacity-45",
        variant === "primary"
          ? "bg-[var(--store-primary)] text-[var(--store-primary-fg)] hover:brightness-110"
          : "border border-[var(--store-border)] bg-transparent text-[var(--store-fg)] hover:bg-[var(--store-surface)]",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
