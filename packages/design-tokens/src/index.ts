export { palette, neutral, status } from "./colors";
export type { PaletteColor } from "./colors";
export { motionConfig } from "./motion";
export type { MotionDuration, MotionEasing } from "./motion";

export const radius = {
  sm: "0.375rem",
  md: "0.625rem",
  lg: "1rem",
  xl: "1.5rem",
  /** Reserved for avatars, icon buttons and the cart badge only. */
  full: "9999px",
} as const;

export const spacing = {
  /** Horizontal page gutter, fluid from mobile to desktop. */
  gutter: "clamp(1rem, 4vw, 4rem)",
  /** Vertical rhythm between major page sections. */
  section: "clamp(3rem, 8vw, 6rem)",
  /** Maximum content width for marketplace pages. */
  maxWidth: "1320px",
} as const;

export const breakpoints = {
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
} as const;

/** Storefront theme presets available to sellers (see §4 of the product brief). */
export const storeThemePresets = [
  "MINIMAL",
  "VIBRANT",
  "ARTISAN",
  "TECH",
] as const;

export type StoreThemePreset = (typeof storeThemePresets)[number];
