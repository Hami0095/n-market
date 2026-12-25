import type {
  StorefrontThemeConfig,
  StorefrontThemePreset,
} from "@marketplace/types";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "../lib/cn";
import { buildStorefrontTheme, THEME_RECIPES } from "./theme-engine";

/**
 * Storefront chrome.
 *
 * Server components: a public storefront renders with no client JavaScript at
 * all. Every visual decision reads a `--store-*` custom property set by the
 * theme engine, so the same markup becomes five visually distinct storefronts
 * without shipping five stylesheets.
 */

export function StorefrontRoot({
  theme,
  children,
  className,
  style,
}: {
  theme: StorefrontThemeConfig;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      data-preset={theme.preset}
      className={cn("tr-store min-w-0", className)}
      style={
        {
          ...buildStorefrontTheme(theme),
          background: "var(--store-bg)",
          color: "var(--store-fg)",
          fontFamily: "var(--store-font)",
          ...style,
        } as CSSProperties
      }
    >
      {children}
    </div>
  );
}

/** Page width. Denser presets run wider; luxury runs narrower. */
export function StoreContainer({
  preset,
  children,
  className,
}: {
  preset: StorefrontThemePreset;
  children: ReactNode;
  className?: string;
}) {
  const width =
    preset === "MINIMAL_LUXURY"
      ? "max-w-5xl"
      : preset === "STREETWEAR_BOLD" || preset === "CLEAN_TECH"
        ? "max-w-7xl"
        : "max-w-6xl";
  return (
    <div
      className={cn("mx-auto w-full px-4 sm:px-6 lg:px-8", width, className)}
    >
      {children}
    </div>
  );
}

export function StoreHeading({
  children,
  level = 2,
  display,
  className,
}: {
  children: ReactNode;
  level?: 1 | 2 | 3;
  /** Use the preset's display size rather than the section size. */
  display?: boolean;
  className?: string;
}) {
  const Tag = `h${level}` as const satisfies "h1" | "h2" | "h3";
  return (
    <Tag
      className={cn("text-balance [overflow-wrap:anywhere]", className)}
      style={{
        fontWeight: "var(--store-heading-weight)" as unknown as number,
        letterSpacing: "var(--store-heading-tracking)",
        textTransform: "var(--store-heading-transform)" as unknown as
          "none" | "uppercase",
        fontSize: display
          ? "var(--store-display)"
          : level === 2
            ? "clamp(1.55rem, 3.2cqw, 2.75rem)"
            : "1.375rem",
        lineHeight: display ? 1.02 : 1.12,
      }}
    >
      {children}
    </Tag>
  );
}

export function StoreSection({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={className}
      style={{ paddingBlock: "calc(var(--store-section-gap) / 2)" }}
    >
      {children}
    </section>
  );
}

export function StoreButton({
  children,
  href,
  variant = "primary",
  buttonStyle,
  className,
}: {
  children: ReactNode;
  href?: string;
  variant?: "primary" | "accent" | "quiet";
  buttonStyle: StorefrontThemeConfig["button"];
  className?: string;
}) {
  const palette =
    variant === "accent"
      ? { bg: "var(--store-accent)", fg: "var(--store-on-accent)" }
      : { bg: "var(--store-primary)", fg: "var(--store-on-primary)" };

  const outline = buttonStyle === "OUTLINE" || variant === "quiet";

  const style: CSSProperties = {
    borderRadius: "var(--store-button-radius)",
    background: outline ? "transparent" : palette.bg,
    color: outline ? "var(--store-fg)" : palette.fg,
    border: outline ? "1px solid var(--store-border)" : "1px solid transparent",
  };

  const classes = cn(
    "inline-flex items-center justify-center px-6 py-3 text-sm font-bold",
    "transition-transform duration-150 motion-safe:hover:-translate-y-0.5",
    "motion-reduce:transition-none",
    className,
  );

  if (href) {
    return (
      <a href={href} className={classes} style={style}>
        {children}
      </a>
    );
  }
  return (
    <span className={classes} style={style}>
      {children}
    </span>
  );
}

/**
 * Store header.
 *
 * Three structurally different compositions, not one with a modifier: a
 * standard bar, a centred stack, and a stripped single line.
 */
export function StoreHeader({
  theme,
  name,
  logoUrl,
  tagline,
  links,
}: {
  theme: StorefrontThemeConfig;
  name: string;
  logoUrl: string | null;
  tagline?: string | null;
  links: Array<{ label: string; href: string }>;
}) {
  // A plain <img>: this package is framework-agnostic and must not depend on
  // next/image. Sizes and aspect ratios are fixed here so nothing shifts.
  const logo = logoUrl ? (
    <img
      src={logoUrl}
      alt=""
      width={44}
      height={44}
      loading="eager"
      className="h-11 w-11 shrink-0 object-cover"
      style={{ borderRadius: "var(--store-radius)" }}
    />
  ) : null;

  if (theme.header === "CENTERED") {
    return (
      <header
        style={{
          borderBottom: "var(--store-border-width) solid var(--store-border)",
          paddingBlock: "2rem",
        }}
      >
        <StoreContainer preset={theme.preset} className="text-center">
          <div className="flex flex-col items-center gap-3">
            {logo}
            <StoreHeading level={1}>{name}</StoreHeading>
            {tagline ? (
              <p
                className="max-w-xl text-sm"
                style={{ color: "var(--store-muted)" }}
              >
                {tagline}
              </p>
            ) : null}
          </div>
          <StoreNav links={links} className="mt-5 justify-center" />
        </StoreContainer>
      </header>
    );
  }

  if (theme.header === "MINIMAL") {
    return (
      <header
        style={{
          borderBottom: "var(--store-border-width) solid var(--store-border)",
          minHeight: "var(--store-header-height)",
        }}
      >
        <StoreContainer
          preset={theme.preset}
          className="flex min-h-[inherit] flex-wrap items-center justify-between gap-3 py-3"
        >
          <span className="truncate text-lg font-bold tracking-tight">
            {name}
          </span>
          <StoreNav links={links} compact />
        </StoreContainer>
      </header>
    );
  }

  return (
    <header
      style={{
        borderBottom: "var(--store-border-width) solid var(--store-border)",
        minHeight: "var(--store-header-height)",
      }}
    >
      <StoreContainer
        preset={theme.preset}
        className="flex min-h-[inherit] flex-wrap items-center justify-between gap-4 py-3"
      >
        <div className="flex min-w-0 items-center gap-3">
          {logo}
          <StoreHeading level={1} className="truncate !text-2xl">
            {name}
          </StoreHeading>
        </div>
        <StoreNav links={links} />
      </StoreContainer>
    </header>
  );
}

function StoreNav({
  links,
  compact,
  className,
}: {
  links: Array<{ label: string; href: string }>;
  compact?: boolean;
  className?: string;
}) {
  if (links.length === 0) return null;
  return (
    <nav
      className={cn(
        "flex flex-wrap items-center gap-x-5 gap-y-2 font-bold",
        compact ? "text-xs" : "text-sm",
        className,
      )}
      aria-label="Store"
    >
      {/* Keyed by position, not href: a preview has nowhere to navigate to and
          passes "#" for every link, so hrefs are not unique. The list is
          static and never reorders, so the index is a stable identity. */}
      {links.map((link, index) => (
        <a
          key={`${index}-${link.href}`}
          href={link.href}
          className="transition-opacity duration-150 hover:underline hover:underline-offset-4 motion-reduce:transition-none"
          style={{ color: "var(--store-muted)" }}
        >
          {link.label}
        </a>
      ))}
    </nav>
  );
}

export function StoreFooter({
  theme,
  name,
  children,
}: {
  theme: StorefrontThemeConfig;
  name: string;
  children?: ReactNode;
}) {
  return (
    <footer
      className="mt-12"
      style={{
        borderTop: "var(--store-border-width) solid var(--store-border)",
        paddingBlock: "2.5rem",
      }}
    >
      <StoreContainer preset={theme.preset}>
        <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
          <span style={{ color: "var(--store-muted)" }}>
            © {new Date().getUTCFullYear()} {name}
          </span>
          {children}
        </div>
      </StoreContainer>
    </footer>
  );
}

/** Theme-aware label used for preset names in pickers and previews. */
export function presetLabel(preset: StorefrontThemePreset): string {
  return THEME_RECIPES[preset].label;
}
