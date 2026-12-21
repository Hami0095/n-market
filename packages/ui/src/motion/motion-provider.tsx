"use client";

import { MotionConfig, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import { transitions } from "./variants";

/**
 * Wraps an app so every Framer Motion animation inside it honours the user's
 * `prefers-reduced-motion` setting. With reduced motion requested, Framer
 * strips transform/layout animation and keeps only opacity changes, so
 * interfaces stay legible without movement.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={transitions.normal}>
      {children}
    </MotionConfig>
  );
}

/**
 * Returns motion props that collapse to a no-op when the user prefers reduced
 * motion. Use for decorative animation that should disappear entirely rather
 * than merely shorten — parallax, floating collages, auto-advancing carousels.
 */
export function useOptionalMotion<T extends Record<string, unknown>>(
  props: T,
): T | Record<string, never> {
  const prefersReduced = useReducedMotion();
  return prefersReduced ? {} : props;
}

export { useReducedMotion };
