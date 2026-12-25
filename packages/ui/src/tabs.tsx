"use client";

import * as TabsPrimitive from "@radix-ui/react-tabs";
import { motion } from "framer-motion";
import {
  createContext,
  forwardRef,
  useContext,
  useId,
  type ComponentPropsWithoutRef,
  type ElementRef,
} from "react";
import { cn } from "./lib/cn";

/**
 * Tabs with an active indicator that slides between triggers using a shared
 * `layoutId`, rather than being redrawn. Used for order status filters,
 * settings groups and storefront sections.
 */
const TabsIndicatorContext = createContext<string>("tabs");

export const Tabs = forwardRef<
  ElementRef<typeof TabsPrimitive.Root>,
  ComponentPropsWithoutRef<typeof TabsPrimitive.Root>
>(function Tabs(props, ref) {
  const id = useId();
  return (
    <TabsIndicatorContext.Provider value={id}>
      <TabsPrimitive.Root ref={ref} {...props} />
    </TabsIndicatorContext.Provider>
  );
});

export const TabsList = forwardRef<
  ElementRef<typeof TabsPrimitive.List>,
  ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(function TabsList({ className, ...props }, ref) {
  return (
    <TabsPrimitive.List
      ref={ref}
      className={cn(
        "scroll-rail relative flex items-center gap-0.5 overflow-x-auto rounded-full bg-neutral-100 p-1",
        className,
      )}
      {...props}
    />
  );
});

export const TabsTrigger = forwardRef<
  ElementRef<typeof TabsPrimitive.Trigger>,
  ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger> & { count?: number }
>(function TabsTrigger({ className, children, count, ...props }, ref) {
  const layoutId = useContext(TabsIndicatorContext);
  return (
    <TabsPrimitive.Trigger
      ref={ref}
      className={cn(
        "group relative isolate flex grow justify-center whitespace-nowrap rounded-full px-3 py-2 text-sm font-bold text-neutral-500",
        "transition-colors duration-150 hover:text-ink",
        "data-[state=active]:bg-ink data-[state=active]:text-canvas",
        className,
      )}
      {...props}
    >
      <span className="flex items-center gap-2">
        {children}
        {typeof count === "number" ? (
          <span className="rounded-sm bg-neutral-100 px-1.5 py-0.5 text-[0.6875rem] text-neutral-600 group-data-[state=active]:bg-lime group-data-[state=active]:text-ink">
            {count}
          </span>
        ) : null}
      </span>
      <span className="pointer-events-none absolute inset-0 -z-10 group-data-[state=active]:block hidden">
        <motion.span
          layoutId={layoutId}
          className="block h-full w-full rounded-full bg-ink"
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        />
      </span>
    </TabsPrimitive.Trigger>
  );
});

export const TabsContent = forwardRef<
  ElementRef<typeof TabsPrimitive.Content>,
  ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(function TabsContent({ className, ...props }, ref) {
  return (
    <TabsPrimitive.Content
      ref={ref}
      className={cn(
        "mt-6 focus-visible:outline-none",
        "data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:slide-in-from-bottom-1 duration-200",
        className,
      )}
      {...props}
    />
  );
});
