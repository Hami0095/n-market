"use client";

import { cn, useReducedMotion } from "@marketplace/ui";
import {
  animate,
  motion,
  useMotionValue,
  useTransform,
  type Transition,
} from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

/**
 * The Trinklin wordmark, with a hover that runs like liquid.
 *
 * Two fills travel across the word from the left, one behind the other:
 *
 *   lead   deep purple, carrying the wordmark in light green
 *   trail  lime, carrying the wordmark in black
 *
 * The lead carries the lighter green because it reads against the deep purple;
 * brand lime on that ground is darker than the fill expects. The light variant
 * is the brand lime lifted 35% toward white, derived from the brand value
 * rather than picked by eye, and lives beside the other colour variants of the
 * wordmark.
 *
 * The lead gets the run to itself before the trail sets off, which is the
 * whole reason the purple is legible. An earlier version cross-faded the two
 * inside 240ms and the purple held the screen for about a tenth of a second:
 * technically present, impossible to see.
 *
 * Each fill is a `clip-path` inset travelling right, its leading corners
 * rounded and its trailing corners square -- a meniscus, the curved front edge
 * a liquid makes as it runs, flattening as the fill completes. The box itself
 * has square corners, so the only curve on screen is the moving edge.
 *
 * The clip string is built from a single animated number rather than animated
 * as a string. Framer interpolates a plain number dependably; whether it
 * interpolates between two `clip-path` strings is a question about its value
 * parser, and the answer to a question like that should not decide whether the
 * animation runs or snaps.
 *
 * No colour is animated either. The colours stay themed classes (`bg-ink`,
 * `bg-lime`), so the brand keeps one source of truth and framer is never asked
 * to interpolate a `var()`, which it does not do dependably.
 */

/** How far the fill has run: 0 parked off the left edge, 1 covering the word. */
type Stage = "lead" | "trail";

/** Filling: slow out of the gate, quick once it is moving. */
const FLOW: Transition = { duration: 0.42, ease: [0.65, 0, 0.35, 1] };

/** The trail sets off once the lead is most of the way across. */
const FLOW_TRAIL: Transition = { ...FLOW, delay: 0.26 };

/** Draining back is quicker than filling, and both fills go together. */
const DRAIN: Transition = { duration: 0.2, ease: [0.4, 0, 1, 1] };

/** The curve on the leading edge at rest, in percent. Flattens as it fills. */
const MENISCUS = 70;

export function Logo({
  className,
  tone = "ink",
}: {
  className?: string;
  tone?: "ink" | "canvas";
}) {
  const [hovered, setHovered] = useState(false);

  const restSrc =
    tone === "canvas"
      ? "/trinklin/logo/trinklin-lime.svg"
      : "/trinklin/logo/trinklin-ink.svg";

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
      {/* The negative margin cancels the padding, so the header does not shift
          when a fill appears. Square corners: see the note above. */}
      <span className="relative -mx-2 inline-flex px-2 py-1">
        <Fill
          src="/trinklin/logo/trinklin-lime-light.svg"
          background="bg-ink"
          filled={hovered}
          stage="lead"
        />
        <Fill
          src="/trinklin/logo/trinklin-black.svg"
          background="bg-lime"
          filled={hovered}
          stage="trail"
        />

        {/* The resting wordmark holds the box open, and must stay BELOW the
            fills. It is deliberately not `relative`: a positioned sibling with
            `z-index: auto` paints above the absolutely positioned fills, which
            is what hid them -- the fills washed across as colour around the
            glyphs while the word itself stayed brand ink, so the two wordmark
            colours never appeared at all. A static, in-flow block paints
            beneath positioned siblings, which is what this wants. */}
        <span className="block">
          <Image
            src={restSrc}
            alt="Trinklin"
            width={110}
            height={28}
            priority
            className="h-8 w-auto xl:h-9"
          />
        </span>
      </span>
    </Link>
  );
}

/**
 * One coloured fill and the wordmark it carries, clipped as a single piece so
 * the word changes colour exactly where the liquid has reached, rather than
 * fading in across the whole of it at once.
 *
 * `aria-hidden`, and the image carries no alt text: the link is already
 * labelled, and the stacked copies of one word would otherwise be announced
 * once each.
 */
function Fill({
  src,
  background,
  filled,
  stage,
}: {
  src: string;
  background: string;
  filled: boolean;
  stage: Stage;
}) {
  const reduced = useReducedMotion();
  const progress = useMotionValue(0);

  const clipPath = useTransform(progress, (run: number) => {
    const remaining = (1 - run) * 100;
    const curve = (1 - run) * MENISCUS;
    return `inset(0% ${remaining}% 0% 0% round 0% ${curve}% ${curve}% 0%)`;
  });

  useEffect(() => {
    // Reduced motion gets the finished state without the travel.
    if (reduced) {
      progress.set(filled ? 1 : 0);
      return;
    }
    const controls = animate(
      progress,
      filled ? 1 : 0,
      filled ? (stage === "trail" ? FLOW_TRAIL : FLOW) : DRAIN,
    );
    return () => controls.stop();
  }, [filled, stage, reduced, progress]);

  return (
    <motion.span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
      style={{ clipPath }}
    >
      <span className={cn("absolute inset-0", background)} />
      <span className="absolute inset-0 flex items-center px-2 py-1">
        <Image
          src={src}
          alt=""
          width={110}
          height={28}
          className="h-8 w-auto xl:h-9"
        />
      </span>
    </motion.span>
  );
}
