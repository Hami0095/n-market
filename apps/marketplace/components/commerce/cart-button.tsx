"use client";

import { Button, Drawer, DrawerPresence, DrawerTrigger } from "@marketplace/ui";
import { AnimatePresence, motion } from "framer-motion";
import { ShoppingBag } from "lucide-react";
import { useState } from "react";
import { useCart } from "../../lib/state/cart";
import { CartPanel } from "./cart-panel";

/**
 * Cart trigger with an animated count badge.
 *
 * The badge is rendered only after the persisted cart has been read, so the
 * server markup and the first client render agree.
 */
export function CartButton() {
  const { itemCount, ready } = useCart();
  const [open, setOpen] = useState(false);

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={
            ready && itemCount > 0
              ? `Cart, ${itemCount} ${itemCount === 1 ? "item" : "items"}`
              : "Cart"
          }
        >
          <ShoppingBag className="h-4.5 w-4.5" aria-hidden="true" />
          <AnimatePresence>
            {ready && itemCount > 0 ? (
              <motion.span
                key={itemCount}
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.6, opacity: 0 }}
                transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                aria-hidden="true"
                className="absolute -right-0.5 -top-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-ink px-1 text-[0.625rem] font-medium tabular-nums text-canvas"
              >
                {itemCount > 99 ? "99+" : itemCount}
              </motion.span>
            ) : null}
          </AnimatePresence>
        </Button>
      </DrawerTrigger>
      <DrawerPresence open={open}>
        <CartPanel onClose={() => setOpen(false)} />
      </DrawerPresence>
    </Drawer>
  );
}
