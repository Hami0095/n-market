import { motionConfig } from "@marketplace/design-tokens";
import type { Transition, Variants } from "framer-motion";

const { duration, easing, distance, stagger } = motionConfig;

const ease = easing.standard as unknown as Transition["ease"];
const easeSmooth = easing.smooth as unknown as Transition["ease"];

export const transitions = {
  fast: { duration: duration.fast, ease } satisfies Transition,
  normal: { duration: duration.normal, ease } satisfies Transition,
  slow: { duration: duration.slow, ease } satisfies Transition,
  smooth: { duration: duration.normal, ease: easeSmooth } satisfies Transition,
} as const;

/**
 * Page entry/exit. Deliberately short so navigation never feels sluggish,
 * and transform-only so it cannot cause layout shift.
 */
export const pageVariants: Variants = {
  hidden: { opacity: 0, y: distance.page },
  visible: { opacity: 1, y: 0, transition: transitions.normal },
  exit: { opacity: 0, transition: transitions.fast },
};

/** Dropdowns, popovers, select menus, search suggestions. */
export const popoverVariants: Variants = {
  hidden: { opacity: 0, scale: 0.96, y: -distance.popover },
  visible: { opacity: 1, scale: 1, y: 0, transition: transitions.fast },
  exit: {
    opacity: 0,
    scale: 0.98,
    y: -distance.popover,
    transition: transitions.fast,
  },
};

/** Modal dialogs: overlay fades, panel scales up and rises slightly. */
export const modalVariants: Variants = {
  hidden: { opacity: 0, scale: 0.96, y: distance.modal },
  visible: { opacity: 1, scale: 1, y: 0, transition: transitions.normal },
  exit: {
    opacity: 0,
    scale: 0.98,
    y: distance.modal / 2,
    transition: transitions.fast,
  },
};

export const overlayVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: transitions.normal },
  exit: { opacity: 0, transition: transitions.fast },
};

/** Drawers and side panels. `side` picks the edge the panel travels from. */
export function drawerVariants(
  side: "left" | "right" | "bottom" | "top",
): Variants {
  const offset =
    side === "left"
      ? { x: "-100%" }
      : side === "right"
        ? { x: "100%" }
        : side === "top"
          ? { y: "-100%" }
          : { y: "100%" };

  return {
    hidden: offset,
    visible: {
      x: 0,
      y: 0,
      transition: { duration: duration.slow, ease: easeSmooth },
    },
    exit: {
      ...offset,
      transition: { duration: duration.normal, ease: easeSmooth },
    },
  };
}

/**
 * Staggered lists (product grids, menu items, order rows).
 *
 * Children render immediately and only their opacity/transform is staggered,
 * so important content is never withheld from the user.
 */
export const staggerContainer: Variants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: stagger.normal, delayChildren: 0.02 },
  },
};

export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: transitions.normal },
};

/** Toast notifications entering from the screen edge. */
export const toastVariants: Variants = {
  hidden: { opacity: 0, x: 24, scale: 0.98 },
  visible: { opacity: 1, x: 0, scale: 1, transition: transitions.normal },
  exit: { opacity: 0, x: 24, transition: transitions.fast },
};

/** Shared hover/press feedback for interactive cards and buttons. */
export const pressable = {
  whileHover: { y: -2 },
  whileTap: { scale: 0.985 },
  transition: transitions.fast,
} as const;

/** Collapsible settings groups and accordion panels. */
export const collapseVariants: Variants = {
  hidden: { height: 0, opacity: 0 },
  visible: {
    height: "auto",
    opacity: 1,
    transition: { duration: duration.normal, ease: easeSmooth },
  },
  exit: {
    height: 0,
    opacity: 0,
    transition: { duration: duration.fast, ease: easeSmooth },
  },
};
