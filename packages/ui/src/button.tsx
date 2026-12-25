"use client";

import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "./lib/cn";

const buttonVariants = cva(
  [
    "relative inline-flex items-center justify-center gap-2 whitespace-nowrap",
    "font-bold tracking-[-0.02em] select-none",
    "transition-[background-color,color,border-color,box-shadow,transform,opacity]",
    "duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]",
    "motion-safe:active:scale-[0.985]",
    "disabled:pointer-events-none disabled:opacity-45",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
  ],
  {
    variants: {
      variant: {
        primary: "bg-ink text-canvas hover:bg-ink hover:text-lime motion-safe:hover:-translate-y-0.5",
        solid: "bg-ink text-canvas hover:bg-neutral-800",
        outline:
          "border-[1.5px] border-ink bg-canvas text-ink hover:bg-lilac",
        ghost: "text-ink hover:bg-lilac/55 hover:text-ink",
        danger: "bg-danger text-canvas hover:brightness-110 shadow-subtle",
        link: "text-ink underline underline-offset-4 decoration-neutral-300 hover:decoration-ink",
      },
      size: {
        sm: "h-9 rounded-full px-3 text-sm",
        md: "h-11 rounded-full px-5 text-sm",
        lg: "h-13 rounded-full px-5 sm:px-7 text-base",
        icon: "h-10 w-10 rounded-full",
        "icon-sm": "h-8 w-8 rounded-full",
      },
      block: { true: "w-full", false: "" },
    },
    defaultVariants: { variant: "primary", size: "md", block: false },
  },
);

export interface ButtonProps
  extends
    ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  /** Render as the single child element instead of a `<button>`. */
  asChild?: boolean;
  /** Shows a spinner and blocks interaction. Button width is preserved. */
  loading?: boolean;
  /** Announced to screen readers while `loading` is true. */
  loadingLabel?: string;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      className,
      variant,
      size,
      block,
      asChild = false,
      loading = false,
      loadingLabel = "Working",
      leadingIcon,
      trailingIcon,
      children,
      disabled,
      type,
      ...props
    },
    ref,
  ) {
    if (asChild) {
      return (
        <Slot
          ref={ref}
          className={cn(buttonVariants({ variant, size, block }), className)}
          {...props}
        >
          {children}
        </Slot>
      );
    }

    return (
      <button
        ref={ref}
        type={type ?? "button"}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={cn(buttonVariants({ variant, size, block }), className)}
        {...props}
      >
        {loading ? (
          <>
            <span className="invisible" aria-hidden="true">
              {children}
            </span>
            <span className="absolute inset-0 flex items-center justify-center">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span className="sr-only">{loadingLabel}</span>
            </span>
          </>
        ) : (
          <>
            {leadingIcon}
            {children}
            {trailingIcon}
          </>
        )}
      </button>
    );
  },
);

export { buttonVariants };
