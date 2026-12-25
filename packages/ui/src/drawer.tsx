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
import { drawerVariants, overlayVariants } from "./motion/variants";

/**
 * Slide-in panel, used for the mobile navigation drawer, the cart side panel,
 * marketplace filters and the seller portal's mobile sidebar.
 *
 * Built on Radix Dialog, so it inherits focus trapping and restore,
 * Escape-to-close, click-outside-to-close and background scroll locking.
 * Motion is composed via `asChild` — see the note in `dialog.tsx`.
 */
export const Drawer = DialogPrimitive.Root;
export const DrawerTrigger = DialogPrimitive.Trigger;
export const DrawerClose = DialogPrimitive.Close;

export type DrawerSide = "left" | "right" | "top" | "bottom";

const sideClasses: Record<DrawerSide, string> = {
  left: "inset-y-0 left-0 h-full w-[min(22rem,88vw)] border-r",
  right: "inset-y-0 right-0 h-full w-[min(26rem,92vw)] border-l",
  top: "inset-x-0 top-0 w-full max-h-[85dvh] border-b",
  bottom: "inset-x-0 bottom-0 w-full max-h-[85dvh] border-t rounded-t-xl",
};

export interface DrawerContentProps extends Omit<
  ComponentPropsWithoutRef<typeof DialogPrimitive.Content>,
  "asChild" | "onAnimationStart" | "onDragStart" | "onDragEnd" | "onDrag"
> {
  side?: DrawerSide;
  title: string;
  description?: string;
  hideHeader?: boolean;
  footer?: ReactNode;
}

export const DrawerContent = forwardRef<
  ElementRef<typeof DialogPrimitive.Content>,
  DrawerContentProps
>(function DrawerContent(
  {
    className,
    children,
    side = "right",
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
          className="fixed inset-0 z-50 bg-ink/45 backdrop-blur-[2px]"
        />
      </DialogPrimitive.Overlay>

      <DialogPrimitive.Content ref={ref} asChild forceMount {...props}>
        <motion.div
          initial="hidden"
          animate="visible"
          exit="exit"
          variants={drawerVariants(side)}
          className={cn(
            "fixed z-50 flex flex-col border-neutral-200 bg-surface shadow-overlay",
            sideClasses[side],
            className,
          )}
        >
          <div
            className={cn(
              hideHeader
                ? "sr-only"
                : "flex items-start justify-between gap-4 border-b border-neutral-200 px-5 py-4",
            )}
          >
            <div className="flex flex-col gap-1">
              <DialogPrimitive.Title className="text-xl tracking-tight font-bold">
                {title}
              </DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description className="text-sm text-neutral-500">
                  {description}
                </DialogPrimitive.Description>
              ) : null}
            </div>
            {!hideHeader && (
              <DialogPrimitive.Close
                aria-label="Close panel"
                className="-mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-lilac text-ink transition-colors duration-150 hover:bg-neutral-100 hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </DialogPrimitive.Close>
            )}
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain">
            {children}
          </div>

          {footer ? (
            <div className="border-t border-neutral-200 px-5 py-4">
              {footer}
            </div>
          ) : null}
        </motion.div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
});

/** Wrap `DrawerContent` in this so its slide-out animation runs before unmount. */
export function DrawerPresence({
  open,
  children,
}: {
  open: boolean;
  children: ReactNode;
}) {
  return <AnimatePresence>{open ? children : null}</AnimatePresence>;
}
