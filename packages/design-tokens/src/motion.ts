/**
 * Centralized motion configuration.
 *
 * Every animation in every app reads its duration and easing from here.
 * Do not define one-off duration or easing values in components — if a new
 * value is genuinely needed, add it to this file so it can be reviewed.
 */
export const motionConfig = {
  duration: {
    /** Micro-interactions: hover, press, checkbox, toggle. */
    fast: 0.15,
    /** Default: page entry, dropdowns, modals, toasts. */
    normal: 0.25,
    /** Drawers, sheets, large surfaces travelling a long distance. */
    slow: 0.35,
  },
  easing: {
    /** Expressive ease-out. Default for entrances. */
    standard: [0.22, 1, 0.36, 1],
    /** Symmetric ease-in-out. Use for moves and exits. */
    smooth: [0.4, 0, 0.2, 1],
  },
  /** Per-child delay for staggered lists. Kept small so content is never withheld. */
  stagger: {
    tight: 0.025,
    normal: 0.04,
  },
  /** Distance, in px, that entering content travels. */
  distance: {
    page: 10,
    popover: 4,
    modal: 8,
  },
} as const;

export type MotionDuration = keyof typeof motionConfig.duration;
export type MotionEasing = keyof typeof motionConfig.easing;
