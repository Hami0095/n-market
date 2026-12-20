"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import { pageVariants, staggerContainer, staggerItem } from "./variants";

/**
 * Entry animation for a routed page.
 *
 * Deliberately entry-only: App Router cannot reliably run an exit animation
 * before a navigation commits, and faking one by delaying the route change
 * breaks browser back/forward and makes navigation feel slow. Keying this on
 * the pathname in a layout gives a smooth re-entry on every navigation.
 */
export function PageTransition({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={pageVariants}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/** Container that staggers the entrance of its `StaggerItem` children. */
export function Stagger({
  children,
  className,
  as: _as,
}: {
  children: ReactNode;
  className?: string;
  as?: never;
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={staggerContainer}
      className={cn(className)}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div variants={staggerItem} className={className}>
      {children}
    </motion.div>
  );
}

/**
 * Reveals its children once they scroll into view. Runs a single time so
 * scrolling back up does not replay the animation.
 */
export function Reveal({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-80px" }}
      variants={staggerContainer}
      className={className}
    >
      {children}
    </motion.div>
  );
}
