"use client";

import * as SwitchPrimitive from "@radix-ui/react-switch";
import {
  forwardRef,
  type ComponentPropsWithoutRef,
  type ElementRef,
} from "react";
import { cn } from "./lib/cn";

/**
 * Toggle switch. The thumb travels with a transform so the animation stays off
 * the layout thread.
 */
export const Switch = forwardRef<
  ElementRef<typeof SwitchPrimitive.Root>,
  ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>
>(function Switch({ className, ...props }, ref) {
  return (
    <SwitchPrimitive.Root
      ref={ref}
      className={cn(
        "peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent",
        "transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
        "bg-neutral-300 data-[state=checked]:bg-ink",
        "disabled:cursor-not-allowed disabled:opacity-45",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          "pointer-events-none block h-5 w-5 rounded-full bg-surface shadow-subtle data-[state=checked]:bg-lime",
          "transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
          "translate-x-0 data-[state=checked]:translate-x-5",
        )}
      />
    </SwitchPrimitive.Root>
  );
});

/** Switch laid out as a labelled settings row. */
export function SwitchRow({
  label,
  description,
  className,
  ...props
}: ComponentPropsWithoutRef<typeof SwitchPrimitive.Root> & {
  label: string;
  description?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-6", className)}>
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-bold text-ink">{label}</span>
        {description ? (
          <span className="text-xs leading-relaxed text-neutral-500">
            {description}
          </span>
        ) : null}
      </div>
      <Switch aria-label={label} {...props} />
    </div>
  );
}
