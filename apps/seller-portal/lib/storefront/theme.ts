import type { CSSProperties } from "react";
import type {
  StoreAppearance,
  StoreFontPreset,
  StoreLayoutPreset,
  StoreThemePreset,
} from "@marketplace/types";

/**
 * Storefront theme engine.
 *
 * One codebase renders every seller's storefront. A store's appearance is
 * data, not code: this module turns a `StoreAppearance` record into CSS custom
 * properties and layout classes, which the storefront components consume.
 *
 * Because the output is custom properties rather than swapped class names, a
 * change in the seller's settings transitions smoothly — the properties that
 * reference these variables animate when the variable's value changes.
 */

type ThemeRecipe = {
  label: string;
  description: string;
  /** Page background. */
  background: string;
  /** Card and panel surfaces. */
  surface: string;
  /** Body text. */
  foreground: string;
  /** Secondary text. */
  muted: string;
  border: string;
  /** Corner radius for cards and media, in rem. */
  radius: string;
  /** Headline letter-spacing. */
  tracking: string;
  /** Headline weight. */
  headingWeight: string;
  /** Headline casing. */
  headingTransform: "none" | "uppercase";
  /** Shadow applied to product cards. */
  shadow: string;
  /** How strongly the seller's primary colour is used. */
  accentUsage: "subtle" | "bold";
};

/**
 * The four presets. Each is a complete, deliberate look — not a colour swap —
 * so the same storefront data reads differently under each.
 */
const RECIPES: Record<StoreThemePreset, ThemeRecipe> = {
  MINIMAL: {
    label: "Minimal",
    description: "Clean, monochrome and premium. Lets the photography lead.",
    background: "#FFFFFF",
    surface: "#FAFAF8",
    foreground: "#111111",
    muted: "#73736C",
    border: "#E6E6DE",
    radius: "0.5rem",
    tracking: "-0.02em",
    headingWeight: "450",
    headingTransform: "none",
    shadow: "none",
    accentUsage: "subtle",
  },
  VIBRANT: {
    label: "Vibrant",
    description: "Expressive colour and bold type. Loud, in a good way.",
    background: "#FFFDF7",
    surface: "#FFFFFF",
    foreground: "#140F20",
    muted: "#5C5470",
    border: "#E8E2F2",
    radius: "1.25rem",
    tracking: "-0.035em",
    headingWeight: "650",
    headingTransform: "none",
    shadow: "0 18px 40px -24px rgb(20 15 32 / 0.28)",
    accentUsage: "bold",
  },
  ARTISAN: {
    label: "Artisan",
    description: "Warm, handcrafted and unhurried. Suits makers and studios.",
    background: "#F7F2E9",
    surface: "#FFFCF6",
    foreground: "#2B2118",
    muted: "#7A6A58",
    border: "#E2D6C4",
    radius: "0.75rem",
    tracking: "-0.01em",
    headingWeight: "400",
    headingTransform: "none",
    shadow: "0 10px 30px -22px rgb(43 33 24 / 0.3)",
    accentUsage: "subtle",
  },
  TECH: {
    label: "Tech",
    description: "Sharp, modern and dense. Built for gear and hardware.",
    background: "#0E0E0E",
    surface: "#191919",
    foreground: "#F2F2EC",
    muted: "#9A9A93",
    border: "#2C2C2C",
    radius: "0.375rem",
    tracking: "-0.015em",
    headingWeight: "500",
    headingTransform: "uppercase",
    shadow: "none",
    accentUsage: "bold",
  },
};

const FONT_STACKS: Record<StoreFontPreset, string> = {
  SANS: 'var(--font-geist-sans), "Inter", ui-sans-serif, system-ui, sans-serif',
  SERIF: '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif',
  MONO: 'var(--font-geist-mono), ui-monospace, "SF Mono", Menlo, monospace',
};

/** Layout presets change spacing and hero proportions, not just colour. */
const LAYOUTS: Record<
  StoreLayoutPreset,
  { coverAspect: string; sectionGap: string; gridGap: string }
> = {
  STANDARD: {
    coverAspect: "16 / 6",
    sectionGap: "clamp(2.5rem, 6vw, 4rem)",
    gridGap: "1.25rem",
  },
  EDITORIAL: {
    coverAspect: "16 / 9",
    sectionGap: "clamp(3.5rem, 8vw, 6rem)",
    gridGap: "2rem",
  },
  COMPACT: {
    coverAspect: "16 / 4",
    sectionGap: "clamp(2rem, 4vw, 3rem)",
    gridGap: "0.875rem",
  },
};

/** CSS custom properties, applied to the storefront's root element. */
export type StoreThemeStyle = CSSProperties &
  Record<`--store-${string}`, string>;

/**
 * Builds the inline style for a storefront.
 *
 * `contrastOn` picks black or white text for the seller's primary colour, so a
 * pale brand colour never produces unreadable white-on-lime buttons.
 */
export function buildStoreTheme(appearance: StoreAppearance): StoreThemeStyle {
  const recipe = RECIPES[appearance.theme];
  const layout = LAYOUTS[appearance.layout];
  const primary = normaliseHex(appearance.primaryColor, "#111111");
  const secondary = normaliseHex(appearance.secondaryColor, "#F2F2EC");

  return {
    "--store-bg": recipe.background,
    "--store-surface": recipe.surface,
    "--store-fg": recipe.foreground,
    "--store-muted": recipe.muted,
    "--store-border": recipe.border,
    "--store-primary": primary,
    "--store-primary-fg": contrastOn(primary),
    "--store-secondary": secondary,
    "--store-secondary-fg": contrastOn(secondary),
    "--store-radius": recipe.radius,
    "--store-tracking": recipe.tracking,
    "--store-heading-weight": recipe.headingWeight,
    "--store-heading-transform": recipe.headingTransform,
    "--store-shadow": recipe.shadow,
    "--store-font": FONT_STACKS[appearance.font],
    "--store-cover-aspect": layout.coverAspect,
    "--store-section-gap": layout.sectionGap,
    "--store-grid-gap": layout.gridGap,
    "--store-accent-strength": recipe.accentUsage === "bold" ? "1" : "0.18",
  };
}

export function themeRecipe(preset: StoreThemePreset) {
  return RECIPES[preset];
}

export const THEME_PRESETS = Object.entries(RECIPES).map(([value, recipe]) => ({
  value: value as StoreThemePreset,
  label: recipe.label,
  description: recipe.description,
  swatches: [recipe.background, recipe.foreground, recipe.border],
}));

export const FONT_PRESETS: Array<{
  value: StoreFontPreset;
  label: string;
  stack: string;
}> = [
  { value: "SANS", label: "Sans", stack: FONT_STACKS.SANS },
  { value: "SERIF", label: "Serif", stack: FONT_STACKS.SERIF },
  { value: "MONO", label: "Mono", stack: FONT_STACKS.MONO },
];

export const LAYOUT_PRESETS: Array<{
  value: StoreLayoutPreset;
  label: string;
  description: string;
}> = [
  {
    value: "STANDARD",
    label: "Standard",
    description: "Balanced spacing. A safe choice for most catalogues.",
  },
  {
    value: "EDITORIAL",
    label: "Editorial",
    description:
      "Generous whitespace and a taller cover. Best with few, strong images.",
  },
  {
    value: "COMPACT",
    label: "Compact",
    description: "Tighter grid and a slim cover. Good for large catalogues.",
  },
];

/* ---------------- Colour helpers ---------------- */

/** Accepts `#rgb` or `#rrggbb`; falls back when the value is unusable. */
function normaliseHex(value: string, fallback: string): string {
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

/**
 * Picks a readable foreground for a background colour, using the relative
 * luminance formula from WCAG 2.1 rather than a naive brightness average.
 */
export function contrastOn(hex: string): string {
  const normalised = normaliseHex(hex, "#111111");
  const channel = (offset: number) => {
    const value = parseInt(normalised.slice(offset, offset + 2), 16) / 255;
    return value <= 0.03928
      ? value / 12.92
      : Math.pow((value + 0.055) / 1.055, 2.4);
  };
  const luminance =
    0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return luminance > 0.42 ? "#111111" : "#FFFFFF";
}
