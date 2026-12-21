import type {
  StorefrontFontPreset,
  StorefrontThemeConfig,
  StorefrontThemePreset,
} from "@marketplace/types";

/**
 * The storefront theme engine.
 *
 * One engine, five presets. A preset is not a palette: it changes structure —
 * header composition, product-card treatment, grid rhythm, type scale, border
 * and radius language, and how sections are spaced. Two stores on different
 * presets do not read as the same page recoloured.
 *
 * Everything here compiles to CSS custom properties on one wrapper element.
 * No per-theme stylesheet or component tree is loaded, so a storefront ships
 * no CSS or JavaScript for the four presets it is not using.
 *
 * Seller input never becomes markup or code: colours are validated hex, and
 * every other choice is an enum resolved to values we wrote.
 */

export type ThemeRecipe = {
  label: string;
  /** Who the preset suits, shown in the theme picker. */
  suitedTo: string;
  /** Headline weight and tracking. */
  headingWeight: 400 | 500 | 600 | 700 | 800;
  headingTracking: string;
  headingTransform: "none" | "uppercase";
  /** Display size at the top of the page. */
  displayScale: string;
  /** Corner language. */
  radius: string;
  cardRadius: string;
  /** Hairline vs stated border. */
  borderWidth: string;
  /** Vertical rhythm between homepage sections. */
  sectionGap: string;
  /** Space inside cards and panels. */
  cardPadding: string;
  /** Product image aspect ratio. */
  imageRatio: string;
  /** Elevation treatment. */
  shadow: string;
  /** How prominently the accent colour is used. */
  accent: "reserved" | "structural" | "loud";
  /** True when the preset is designed around a dark canvas. */
  dark: boolean;
};

export const THEME_RECIPES: Record<StorefrontThemePreset, ThemeRecipe> = {
  MINIMAL_LUXURY: {
    label: "Minimal / Luxury",
    suitedTo: "Premium fashion, jewellery, accessories, cosmetics",
    headingWeight: 400,
    headingTracking: "0.01em",
    headingTransform: "none",
    displayScale: "clamp(2rem, 4vw, 3rem)",
    radius: "2px",
    cardRadius: "0px",
    borderWidth: "1px",
    sectionGap: "clamp(4rem, 9vw, 7rem)",
    cardPadding: "1.5rem",
    imageRatio: "3 / 4",
    shadow: "none",
    accent: "reserved",
    dark: false,
  },
  FASHION_EDITORIAL: {
    label: "Fashion / Editorial",
    suitedTo: "Clothing brands, boutiques, lifestyle",
    headingWeight: 500,
    headingTracking: "-0.02em",
    headingTransform: "none",
    displayScale: "clamp(2.5rem, 6vw, 4.5rem)",
    radius: "4px",
    cardRadius: "4px",
    borderWidth: "1px",
    sectionGap: "clamp(3rem, 7vw, 5.5rem)",
    cardPadding: "1.25rem",
    imageRatio: "4 / 5",
    shadow: "0 1px 2px rgb(0 0 0 / 0.04)",
    accent: "structural",
    dark: false,
  },
  STREETWEAR_BOLD: {
    label: "Streetwear / Bold",
    suitedTo: "Streetwear, sneakers, youth and urban fashion",
    headingWeight: 800,
    headingTracking: "-0.03em",
    headingTransform: "uppercase",
    displayScale: "clamp(2.75rem, 8vw, 5.5rem)",
    radius: "0px",
    cardRadius: "0px",
    borderWidth: "2px",
    sectionGap: "clamp(2.5rem, 5vw, 4rem)",
    cardPadding: "1rem",
    imageRatio: "1 / 1",
    shadow: "none",
    accent: "loud",
    dark: true,
  },
  MODERN_COLORFUL: {
    label: "Modern / Colourful",
    suitedTo: "Beauty, skincare, cosmetics, lifestyle",
    headingWeight: 600,
    headingTracking: "-0.015em",
    headingTransform: "none",
    displayScale: "clamp(2.25rem, 5vw, 3.75rem)",
    radius: "16px",
    cardRadius: "18px",
    borderWidth: "0px",
    sectionGap: "clamp(3rem, 6vw, 4.5rem)",
    cardPadding: "1.25rem",
    imageRatio: "1 / 1",
    shadow: "0 8px 24px -12px rgb(0 0 0 / 0.18)",
    accent: "loud",
    dark: false,
  },
  CLEAN_TECH: {
    label: "Clean / Tech",
    suitedTo: "Electronics, gadgets, accessories, technology",
    headingWeight: 600,
    headingTracking: "-0.02em",
    headingTransform: "none",
    displayScale: "clamp(1.875rem, 3.5vw, 2.75rem)",
    radius: "6px",
    cardRadius: "8px",
    borderWidth: "1px",
    sectionGap: "clamp(2.5rem, 5vw, 4rem)",
    cardPadding: "1rem",
    imageRatio: "4 / 3",
    shadow: "none",
    accent: "structural",
    dark: false,
  },
};

const FONT_STACKS: Record<StorefrontFontPreset, string> = {
  DEFAULT: "var(--font-store-default)",
  GROTESK: "var(--font-store-grotesk)",
  EDITORIAL_SERIF: "var(--font-store-editorial)",
  TECH_MONO: "var(--font-store-mono)",
};

export const FONT_PRESET_LABELS: Record<StorefrontFontPreset, string> = {
  DEFAULT: "Default (recommended)",
  GROTESK: "Grotesk",
  EDITORIAL_SERIF: "Editorial serif",
  TECH_MONO: "Technical mono",
};

const HEADER_HEIGHT: Record<StorefrontThemeConfig["header"], string> = {
  STANDARD: "4.5rem",
  CENTERED: "auto",
  MINIMAL: "3.5rem",
};

const GRID_GAP: Record<StorefrontThemeConfig["grid"], string> = {
  SPACIOUS: "clamp(1.5rem, 3vw, 2.5rem)",
  BALANCED: "clamp(1rem, 2vw, 1.5rem)",
  DENSE: "0.5rem",
};

const BUTTON_RADIUS: Record<StorefrontThemeConfig["button"], string> = {
  SOLID: "var(--store-radius)",
  OUTLINE: "var(--store-radius)",
  PILL: "999px",
};

/** Accepts #rgb or #rrggbb; anything else falls back rather than leaking in. */
export function normaliseHex(value: string, fallback: string): string {
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  return fallback;
}

/**
 * Readable text colour for a background, by WCAG 2.1 relative luminance.
 *
 * A seller who picks pale lime as their primary gets dark text on it, not
 * invisible white.
 */
export function contrastOn(hex: string): string {
  const value = normaliseHex(hex, "#111111").slice(1);
  const channel = (pair: string) => {
    const srgb = parseInt(pair, 16) / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  const luminance =
    0.2126 * channel(value.slice(0, 2)) +
    0.7152 * channel(value.slice(2, 4)) +
    0.0722 * channel(value.slice(4, 6));
  return luminance > 0.45 ? "#111111" : "#ffffff";
}

/** Mixes a colour toward its contrast colour, for muted text and hairlines. */
function mix(hex: string, amount: number): string {
  const base = normaliseHex(hex, "#111111").slice(1);
  const toward = contrastOn(hex).slice(1);
  const channel = (index: number) => {
    const from = parseInt(base.slice(index * 2, index * 2 + 2), 16);
    const to = parseInt(toward.slice(index * 2, index * 2 + 2), 16);
    return Math.round(from + (to - from) * amount)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(0)}${channel(1)}${channel(2)}`;
}

/**
 * Compiles a theme configuration into CSS custom properties.
 *
 * Returned as a plain style object so it can be applied to a wrapper in a
 * server component — no client JavaScript is needed to theme a storefront.
 */
export function buildStorefrontTheme(
  config: StorefrontThemeConfig,
): Record<string, string> {
  const recipe = THEME_RECIPES[config.preset];
  const background = normaliseHex(config.colors.background, "#ffffff");
  const primary = normaliseHex(config.colors.primary, "#111111");
  const secondary = normaliseHex(config.colors.secondary, "#f7f7f2");
  const accent = normaliseHex(config.colors.accent, "#c8f169");

  return {
    "--store-bg": background,
    "--store-surface": secondary,
    "--store-fg": contrastOn(background),
    "--store-muted": mix(background, 0.55),
    "--store-border": mix(background, recipe.dark ? 0.22 : 0.14),
    "--store-primary": primary,
    "--store-on-primary": contrastOn(primary),
    "--store-accent": accent,
    "--store-on-accent": contrastOn(accent),
    "--store-surface-fg": contrastOn(secondary),

    "--store-font": FONT_STACKS[config.font],
    "--store-heading-weight": String(recipe.headingWeight),
    "--store-heading-tracking": recipe.headingTracking,
    "--store-heading-transform": recipe.headingTransform,
    "--store-display": recipe.displayScale,

    "--store-radius": recipe.radius,
    "--store-card-radius": recipe.cardRadius,
    "--store-border-width": recipe.borderWidth,
    "--store-section-gap": recipe.sectionGap,
    "--store-card-padding": recipe.cardPadding,
    "--store-image-ratio": recipe.imageRatio,
    "--store-shadow": recipe.shadow,
    "--store-header-height": HEADER_HEIGHT[config.header],
    "--store-grid-gap": GRID_GAP[config.grid],
    "--store-button-radius": BUTTON_RADIUS[config.button],
    "--store-columns": String(config.productGridColumns),
  };
}

/** The preset list for a theme picker, in presentation order. */
export const THEME_PRESET_OPTIONS = (
  Object.keys(THEME_RECIPES) as StorefrontThemePreset[]
).map((preset) => ({
  value: preset,
  label: THEME_RECIPES[preset].label,
  suitedTo: THEME_RECIPES[preset].suitedTo,
}));
