/**
 * Canonical palette for the social-commerce marketplace.
 *
 * These are the single source of truth. The Tailwind theme in
 * `@marketplace/ui/styles/theme.css` mirrors these values as CSS custom
 * properties; never hardcode a hex value in a component.
 */
export const palette = {
  /** Primary page background. */
  canvas: "#F7F7F2",
  /** Primary text. */
  ink: "#111111",
  /** Secondary surfaces (cards, sheets, inputs). */
  surface: "#FFFFFF",
  /** Dark surfaces (footers, inverted sections, admin chrome). */
  charcoal: "#202020",
  /** Primary accent. Used for CTAs, active states and highlights. */
  lime: "#C8F169",
  /** Secondary accent. Illustrations and special visual elements only. */
  violet: "#8B6CFF",
} as const;

/**
 * Neutral ramp derived from the ink/canvas pair. Used for muted text,
 * borders and subtle fills so every surface stays in the same family.
 */
export const neutral = {
  50: "#FAFAF8",
  100: "#F2F2EC",
  200: "#E6E6DE",
  300: "#D4D4CA",
  400: "#A3A39A",
  500: "#73736C",
  600: "#55554F",
  700: "#3D3D39",
  800: "#272724",
  900: "#111111",
} as const;

/** Semantic status colors, tuned to sit beside lime without clashing. */
export const status = {
  success: "#1F8A4C",
  successSoft: "#E6F6EC",
  warning: "#B87503",
  warningSoft: "#FDF3E0",
  danger: "#C62B2B",
  dangerSoft: "#FBEAEA",
  info: "#2C62C9",
  infoSoft: "#EAF0FC",
} as const;

export type PaletteColor = keyof typeof palette;
