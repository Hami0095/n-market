import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type HTMLAttributes } from "react";
import { cn } from "./lib/cn";

const cardVariants = cva(
  "bg-surface transition-[box-shadow,border-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
  {
    variants: {
      variant: {
        /** Default: subtle border, no shadow until hovered. */
        bordered: "border border-neutral-200 shadow-subtle",
        /** Raised surfaces that sit above the page, e.g. summary panels. */
        raised: "border border-neutral-200 shadow-raised",
        /** No chrome at all — for image-led cards that supply their own frame. */
        plain: "",
        /** Inverted panel for editorial moments and empty-state callouts. */
        dark: "bg-charcoal text-canvas border border-neutral-800",
      },
      padding: {
        none: "p-0",
        sm: "p-4",
        md: "p-5 sm:p-6",
        lg: "p-6 sm:p-8",
      },
      radius: { md: "rounded-md", lg: "rounded-lg", xl: "rounded-xl" },
      /** Adds hover elevation. Only for cards that are themselves a link or button. */
      interactive: {
        true: "motion-safe:hover:-translate-y-0.5 hover:shadow-raised hover:border-neutral-300",
        false: "",
      },
    },
    defaultVariants: {
      variant: "bordered",
      padding: "md",
      radius: "lg",
      interactive: false,
    },
  },
);

export interface CardProps
  extends HTMLAttributes<HTMLDivElement>, VariantProps<typeof cardVariants> {}

export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { className, variant, padding, radius, interactive, ...props },
  ref,
) {
  return (
    <div
      ref={ref}
      className={cn(
        cardVariants({ variant, padding, radius, interactive }),
        className,
      )}
      {...props}
    />
  );
});

export function CardHeader({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col gap-1.5", className)} {...props} />;
}

export function CardTitle({
  className,
  ...props
}: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn("text-base font-medium tracking-tight", className)}
      {...props}
    />
  );
}

export function CardDescription({
  className,
  ...props
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn("text-sm leading-relaxed text-neutral-500", className)}
      {...props}
    />
  );
}

export function CardContent({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("", className)} {...props} />;
}

export function CardFooter({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("flex items-center gap-3", className)} {...props} />
  );
}

export { cardVariants };
