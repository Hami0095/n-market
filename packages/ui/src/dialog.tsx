"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import {
  forwardRef,
  type ComponentPropsWithoutRef,
  type ElementRef,
  type ReactNode,
} from "react";
import { cn } from "./lib/cn";
import { modalVariants, overlayVariants } from "./motion/variants";

/**
 * Modal dialog.
 *
 * Radix supplies focus trapping, focus restore, Escape-to-close,
 * click-outside-to-close, `aria-modal` and background scroll locking.
 * Framer Motion supplies the overlay fade and the panel's scale-and-rise.
 *
 * The motion elements are composed in via `asChild` rather than
 * `motion.create(DialogPrimitive.Content)`, because Radix forwards React's DOM
 * `onAnimationStart` while Framer defines its own incompatible handler of the
 * same name.
 */
export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export interface DialogContentProps extends Omit<
  ComponentPropsWithoutRef<typeof DialogPrimitive.Content>,
  "asChild" | "onAnimationStart" | "onDragStart" | "onDragEnd" | "onDrag"
> {
  /** Controls the panel's max width. */
  size?: "sm" | "md" | "lg" | "xl";
  /** Hide the default close button when the dialog supplies its own. */
  hideClose?: boolean;
  /** Required by Radix for an accessible name. */
  title: string;
  description?: string;
  /** Hide the header visually while keeping it available to screen readers. */
  hideHeader?: boolean;
  footer?: ReactNode;
}

const sizeClasses = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
} as const;

export const DialogContent = forwardRef<
  ElementRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>(function DialogContent(
  {
    className,
    children,
    size = "md",
    hideClose = false,
    title,
    description,
    hideHeader = false,
    footer,
    ...props
  },
  ref,
) {
  return (
    <DialogPrimitive.Portal forceMount>
      <DialogPrimitive.Overlay asChild forceMount>
        <motion.div
          initial="hidden"
          animate="visible"
          exit="exit"
          variants={overlayVariants}
          className="fixed inset-0 z-50 bg-ink/35 backdrop-blur-[2px]"
        />
      </DialogPrimitive.Overlay>

      <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center overflow-y-auto p-4 sm:p-6">
        <DialogPrimitive.Content ref={ref} asChild forceMount {...props}>
          <motion.div
            initial="hidden"
            animate="visible"
            exit="exit"
            variants={modalVariants}
            className={cn(
              "pointer-events-auto relative w-full rounded-lg border border-neutral-200 bg-surface shadow-overlay",
              "max-h-[calc(100dvh-2rem)] overflow-y-auto",
              sizeClasses[size],
              className,
            )}
          >
            <div className={cn(hideHeader && "sr-only")}>
              <div className={cn(!hideHeader && "px-5 pt-5 sm:px-6 sm:pt-6")}>
                <DialogPrimitive.Title className="text-title font-medium">
                  {title}
                </DialogPrimitive.Title>
                {description ? (
                  <DialogPrimitive.Description className="mt-1.5 text-sm leading-relaxed text-neutral-500">
                    {description}
                  </DialogPrimitive.Description>
                ) : null}
              </div>
            </div>

            <div className="px-5 py-5 sm:px-6 sm:py-6">{children}</div>

            {footer ? (
              <div className="flex items-center justify-end gap-3 border-t border-neutral-200 px-5 py-4 sm:px-6">
                {footer}
              </div>
            ) : null}

            {hideClose ? null : (
              <DialogPrimitive.Close
                aria-label="Close dialog"
                className={cn(
                  "absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-sm text-neutral-500",
                  "transition-colors duration-150 hover:bg-neutral-100 hover:text-ink",
                )}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </DialogPrimitive.Close>
            )}
          </motion.div>
        </DialogPrimitive.Content>
      </div>
    </DialogPrimitive.Portal>
  );
});

/**
 * Wrap `DialogContent` in this so its exit animation runs. Radix unmounts
 * portal content immediately without it.
 */
export function DialogPresence({
  open,
  children,
}: {
  open: boolean;
  children: ReactNode;
}) {
  return <AnimatePresence>{open ? children : null}</AnimatePresence>;
}
