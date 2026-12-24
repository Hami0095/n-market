"use client";

import { cn, useReducedMotion } from "@marketplace/ui";
import { motion, type Transition } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

/**
 * The Trinklin wordmark, with a two-beat hover.
 *
 * The wordmark is an SVG file rather than text, so its colour cannot be
 * animated with `color`. The brand ships the same wordmark in each of its
 * colours, so the hover cross-fades between those files over a highlight that
 * does the same, and no asset is touched:
 *
 *   rest      no highlight, the wordmark in brand ink
 *   beat one  deep purple highlight, the wordmark in lime
 *   beat two  lime highlight, the wordmark in black
 *
 * Both beats land inside a quarter of a second -- the whole point is that it
 * snaps rather than glides.
 *
 * Only opacity is animated, never a colour. Each colour stays a themed class
 * (`bg-ink`, `bg-lime`), so the brand has one source of truth and framer is
 * never asked to interpolate a `var()`, which it does not do dependably.
 */

/** Fast: two beats, 240ms end to end. `times` puts the turn at 45%. */
const SWEEP: Transition = {
  duration: 0.24,
  times: [0, 0.45, 1],
  ease: [0.22, 1, 0.36, 1],
};

/** Leaving is quicker still, and goes straight back rather than replaying. */
const SETTLE: Transition = { duration: 0.14, ease: [0.22, 1, 0.36, 1] };

export function Logo({
  className,
  tone = "ink",
}: {
  className?: string;
  tone?: "ink" | "canvas";
}) {
  const reduced = useReducedMotion();
  const [hovered, setHovered] = useState(false);

  const restSrc =
    tone === "canvas"
      ? "/trinklin/logo/trinklin-lime.svg"
      : "/trinklin/logo/trinklin-ink.svg";

  // Reduced motion still gets the highlight, it just arrives in one step
  // instead of sweeping through two.
  const sweeping = hovered && !reduced;
  const held = hovered && reduced;

  /** [rest, beat one, beat two] while sweeping; a single value otherwise. */
  const beats = (one: number, two: number, atRest = 0) =>
    sweeping ? [atRest, one, two] : held ? two : atRest;

  const transition = sweeping ? SWEEP : SETTLE;

  return (
    <Link
      href="/"
      aria-label="Trinklin home"
      className={cn("inline-flex items-center", className)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
    >
      {/* The negative margin cancels the padding, so adding a highlight does
          not shift the rest of the header. */}
      <span className="relative -mx-2 inline-flex px-2 py-1">
        <motion.span
          aria-hidden="true"
          className="absolute inset-0 rounded-md bg-ink"
          initial={{ opacity: 0 }}
          animate={{ opacity: beats(1, 0) }}
          transition={transition}
        />
        <motion.span
          aria-hidden="true"
          className="absolute inset-0 rounded-md bg-lime"
          initial={{ opacity: 0 }}
          animate={{ opacity: beats(0, 1) }}
          transition={transition}
        />

        {/* The base layer holds the box open; the rest stack over it. */}
        <motion.span
          className="relative block"
          animate={{ opacity: beats(0, 0, 1) }}
          transition={transition}
        >
          <Image
            src={restSrc}
            alt="Trinklin"
            width={110}
            height={28}
            priority
            className="h-7 w-auto"
          />
        </motion.span>

        <Wordmark
          src="/trinklin/logo/trinklin-lime.svg"
          opacity={beats(1, 0)}
          transition={transition}
        />
        <Wordmark
          src="/trinklin/logo/trinklin-black.svg"
          opacity={beats(0, 1)}
          transition={transition}
        />
      </span>
    </Link>
  );
}

/**
 * A wordmark stacked over the base one.
 *
 * `aria-hidden`, with no alt text: the link is already labelled, and three
 * overlapping copies of one word would otherwise be announced three times.
 */
function Wordmark({
  src,
  opacity,
  transition,
}: {
  src: string;
  opacity: number | number[];
  transition: Transition;
}) {
  return (
    <motion.span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center px-2 py-1"
      initial={{ opacity: 0 }}
      animate={{ opacity }}
      transition={transition}
    >
      <Image src={src} alt="" width={110} height={28} className="h-7 w-auto" />
    </motion.span>
  );
}
