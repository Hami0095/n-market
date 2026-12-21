"use client";

import * as LabelPrimitive from "@radix-ui/react-label";
import {
  forwardRef,
  type ComponentPropsWithoutRef,
  type ElementRef,
} from "react";
import { cn } from "./lib/cn";

export const Label = forwardRef<
  ElementRef<typeof LabelPrimitive.Root>,
  ComponentPropsWithoutRef<typeof LabelPrimitive.Root> & { optional?: boolean }
>(function Label({ className, optional, children, ...props }, ref) {
  return (
    <LabelPrimitive.Root
      ref={ref}
      className={cn(
        "text-sm font-medium text-ink peer-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {children}
      {optional ? (
        <span className="ml-1.5 font-normal text-neutral-400">(optional)</span>
      ) : null}
    </LabelPrimitive.Root>
  );
});
