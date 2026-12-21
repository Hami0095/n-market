import type {
  StorefrontConfig,
  StorefrontSection,
  StorefrontThemeConfig,
  StorefrontThemePreset,
} from "@marketplace/types";

/**
 * Defaults a store starts with.
 *
 * A seller must be able to publish without configuring anything, so every
 * field has a sensible value from the moment the store is created.
 *
 * Typography is NOT part of the preset defaults below: every preset starts on
 * the marketplace's DEFAULT font, and changing a preset never changes the
 * font. Typography is an independent, optional choice.
 */

type PresetDefaults = Pick<
  StorefrontThemeConfig,
  "colors" | "header" | "productCard" | "button" | "grid" | "productGridColumns"
>;

export const PRESET_DEFAULTS: Record<StorefrontThemePreset, PresetDefaults> = {
  MINIMAL_LUXURY: {
    colors: {
      primary: "#111111",
      secondary: "#F7F7F2",
      accent: "#8C7B5A",
      background: "#FFFFFF",
    },
    header: "CENTERED",
    productCard: "QUIET",
    button: "OUTLINE",
    grid: "SPACIOUS",
    productGridColumns: 3,
  },
  FASHION_EDITORIAL: {
    colors: {
      primary: "#1A1A1A",
      secondary: "#EFE9E1",
      accent: "#B44A3C",
      background: "#FBF9F6",
    },
    header: "STANDARD",
    productCard: "OVERLAY",
    button: "SOLID",
    grid: "BALANCED",
    productGridColumns: 3,
  },
  STREETWEAR_BOLD: {
    colors: {
      primary: "#0A0A0A",
      secondary: "#1C1C1C",
      accent: "#C8F169",
      background: "#121212",
    },
    header: "STANDARD",
    productCard: "FRAMED",
    button: "PILL",
    grid: "DENSE",
    productGridColumns: 4,
  },
  MODERN_COLORFUL: {
    colors: {
      primary: "#2B1B3D",
      secondary: "#FDEFF4",
      accent: "#E8617F",
      background: "#FFFBFC",
    },
    header: "CENTERED",
    productCard: "FRAMED",
    button: "PILL",
    grid: "BALANCED",
    productGridColumns: 3,
  },
  CLEAN_TECH: {
    colors: {
      primary: "#15202B",
      secondary: "#EEF2F6",
      accent: "#2C62C9",
      background: "#FFFFFF",
    },
    header: "MINIMAL",
    productCard: "QUIET",
    button: "SOLID",
    grid: "DENSE",
    productGridColumns: 4,
  },
};

export function defaultTheme(
  preset: StorefrontThemePreset = "MINIMAL_LUXURY",
): StorefrontThemeConfig {
  return { preset, font: "DEFAULT", ...PRESET_DEFAULTS[preset] };
}

/**
 * The homepage a new store opens with.
 *
 * Enough to look finished on day one: a hero, what they sell, and who they
 * are. The rest are present but switched off, so turning one on is a toggle
 * rather than a decision about what exists.
 */
export function defaultSections(storeName: string): StorefrontSection[] {
  return [
    {
      id: "hero",
      kind: "HERO",
      enabled: true,
      content: {
        heading: storeName,
        subheading: "",
        ctaLabel: "Shop the collection",
        ctaHref: "/",
      },
    },
    {
      id: "new-arrivals",
      kind: "NEW_ARRIVALS",
      enabled: true,
      content: { heading: "New arrivals", limit: 8 },
    },
    {
      id: "category-nav",
      kind: "CATEGORY_NAV",
      enabled: true,
      content: { heading: "Browse" },
    },
    {
      id: "featured-products",
      kind: "FEATURED_PRODUCTS",
      enabled: false,
      content: { heading: "Featured", itemIds: [], limit: 4 },
    },
    {
      id: "best-sellers",
      kind: "BEST_SELLERS",
      enabled: false,
      content: { heading: "Best sellers", limit: 8 },
    },
    {
      id: "featured-collections",
      kind: "FEATURED_COLLECTIONS",
      enabled: false,
      content: { heading: "Collections", itemIds: [] },
    },
    {
      id: "promo",
      kind: "PROMO",
      enabled: false,
      content: { heading: "", body: "", ctaLabel: "", ctaHref: "/" },
    },
    {
      id: "brand-intro",
      kind: "BRAND_INTRO",
      enabled: true,
      content: { heading: "About us", body: "" },
    },
  ];
}

export function defaultConfig(
  storeName: string,
  preset?: StorefrontThemePreset,
): StorefrontConfig {
  return {
    theme: defaultTheme(preset),
    homepage: { sections: defaultSections(storeName) },
  };
}
