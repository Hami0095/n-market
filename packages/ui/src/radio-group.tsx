"use client";

import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import {
  forwardRef,
  type ComponentPropsWithoutRef,
  type ElementRef,
} from "react";
import { cn } from "./lib/cn";

export const RadioGroup = forwardRef<
  ElementRef<typeof RadioGroupPrimitive.Root>,
  ComponentPropsWithoutRef<typeof RadioGroupPrimitive.Root>
>(function RadioGroup({ className, ...props }, ref) {
  return (
    <RadioGroupPrimitive.Root
      ref={ref}
      className={cn("grid gap-2", className)}
      {...props}
    />
  );
});

export const RadioGroupItem = forwardRef<
  ElementRef<typeof RadioGroupPrimitive.Item>,
  ComponentPropsWithoutRef<typeof RadioGroupPrimitive.Item>
>(function RadioGroupItem({ className, ...props }, ref) {
  return (
    <RadioGroupPrimitive.Item
      ref={ref}
      className={cn(
        "aspect-square h-5 w-5 shrink-0 rounded-full border border-neutral-300 bg-surface",
        "transition-[border-color,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]",
        "hover:border-neutral-500",
        "data-[state=checked]:border-ink data-[state=checked]:border-[6px]",
        "disabled:cursor-not-allowed disabled:opacity-45",
        className,
      )}
      {...props}
    />
  );
});

/**
 * Radio rendered as a selectable card. Used for payment method, delivery
 * option and theme preset choices.
 */
export const RadioCard = forwardRef<
  ElementRef<typeof RadioGroupPrimitive.Item>,
  ComponentPropsWithoutRef<typeof RadioGroupPrimitive.Item> & {
    label: string;
    description?: string;
    icon?: React.ReactNode;
  }
>(function RadioCard({ className, label, description, icon, ...props }, ref) {
  return (
    <RadioGroupPrimitive.Item
      ref={ref}
      className={cn(
        "group flex w-full items-start gap-3 rounded-md border border-neutral-200 bg-surface p-4 text-left",
        "transition-[border-color,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
        "hover:border-neutral-400",
        "data-[state=checked]:border-ink data-[state=checked]:shadow-subtle data-[state=checked]:bg-lilac/55",
        "disabled:cursor-not-allowed disabled:opacity-45",
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-neutral-300",
          "transition-[border-width,border-color] duration-150",
          "group-data-[state=checked]:border-[6px] group-data-[state=checked]:border-ink",
        )}
      />
      <span className="flex flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2 text-sm font-bold text-ink">
          {icon}
          {label}
        </span>
        {description ? (
          <span className="text-xs leading-relaxed text-neutral-500">
            {description}
          </span>
        ) : null}
      </span>
    </RadioGroupPrimitive.Item>
  );
});
