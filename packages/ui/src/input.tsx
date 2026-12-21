"use client";

import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "./lib/cn";

const base = [
  "w-full bg-surface text-ink placeholder:text-neutral-400",
  "border border-neutral-300 rounded-md",
  "transition-[border-color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]",
  "hover:border-neutral-400",
  "focus:outline-none focus:border-ink focus:ring-2 focus:ring-ink/10",
  "disabled:bg-neutral-100 disabled:text-neutral-400 disabled:cursor-not-allowed",
  "aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/15",
];

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Icon or adornment rendered inside the field, on the leading edge. */
  leading?: ReactNode;
  /** Icon, button or unit rendered inside the field, on the trailing edge. */
  trailing?: ReactNode;
  inputSize?: "sm" | "md" | "lg";
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, leading, trailing, inputSize = "md", ...props },
  ref,
) {
  const sizing =
    inputSize === "sm"
      ? "h-9 text-sm"
      : inputSize === "lg"
        ? "h-13 text-base"
        : "h-11 text-sm";

  const field = (
    <input
      ref={ref}
      className={cn(
        base,
        sizing,
        "px-3.5",
        leading && "pl-10",
        trailing && "pr-10",
        className,
      )}
      {...props}
    />
  );

  if (!leading && !trailing) return field;

  return (
    <div className="relative">
      {leading ? (
        <span className="pointer-events-none absolute inset-y-0 left-0 flex w-10 items-center justify-center text-neutral-400">
          {leading}
        </span>
      ) : null}
      {field}
      {trailing ? (
        <span className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-neutral-400">
          {trailing}
        </span>
      ) : null}
    </div>
  );
});

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, rows = 4, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={cn(
        base,
        "resize-y px-3.5 py-3 text-sm leading-relaxed",
        className,
      )}
      {...props}
    />
  );
});
