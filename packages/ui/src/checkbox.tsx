"use client";

import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { motion } from "framer-motion";
import {
  forwardRef,
  type ComponentPropsWithoutRef,
  type ElementRef,
} from "react";
import { cn } from "./lib/cn";
import { transitions } from "./motion/variants";

/**
 * Checkbox with an animated draw-on checkmark. The SVG path is animated rather
 * than swapped, which keeps the interaction on the compositor.
 */
export const Checkbox = forwardRef<
  ElementRef<typeof CheckboxPrimitive.Root>,
  ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>
>(function Checkbox({ className, ...props }, ref) {
  return (
    <CheckboxPrimitive.Root
      ref={ref}
      className={cn(
        "peer flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border border-neutral-300 bg-surface",
        "transition-[background-color,border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]",
        "hover:border-neutral-500",
        "data-[state=checked]:border-ink data-[state=checked]:bg-ink",
        "data-[state=indeterminate]:border-ink data-[state=indeterminate]:bg-ink",
        "disabled:cursor-not-allowed disabled:opacity-45",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        className="text-canvas"
        forceMount={undefined}
      >
        <svg
          viewBox="0 0 16 16"
          fill="none"
          className="h-3.5 w-3.5"
          aria-hidden="true"
        >
          <motion.path
            d="M3 8.5L6.2 11.5L13 4.5"
            stroke="currentColor"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={transitions.fast}
          />
        </svg>
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
});

/** Checkbox paired with a label and optional description, as one click target. */
export function CheckboxField({
  label,
  description,
  className,
  ...props
}: ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root> & {
  label: string;
  description?: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 text-sm select-none",
        className,
      )}
    >
      <Checkbox className="mt-0.5" {...props} />
      <span className="flex flex-col gap-0.5">
        <span className="font-medium text-ink">{label}</span>
        {description ? (
          <span className="text-xs leading-relaxed text-neutral-500">
            {description}
          </span>
        ) : null}
      </span>
    </label>
  );
}
