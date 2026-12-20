"use client";

import { Button, DrawerContent, EmptyState, Separator } from "@marketplace/ui";
import { AnimatePresence, motion } from "framer-motion";
import { ShoppingBag, Trash2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { formatMoney } from "../../lib/format";
import { useCart } from "../../lib/state/cart";
import { QuantityStepper } from "./quantity-stepper";

/**
 * Cart side panel.
 *
 * Shows a running subtotal for orientation only — delivery, any platform fee
 * and the final total are calculated by the server at checkout.
 */
export function CartPanel({ onClose }: { onClose: () => void }) {
  const { lines, subtotal, itemCount, storeName, setQuantity, remove } =
    useCart();

  return (
    <DrawerContent
      side="right"
      title="Your cart"
      description={
        storeName ? `Ordering from ${storeName}` : "Nothing here just yet"
      }
      footer={
        lines.length > 0 ? (
          <div className="space-y-3">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-neutral-500">Subtotal</span>
              <span className="text-base font-medium tabular-nums">
                {formatMoney(subtotal)}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-neutral-500">
              Delivery and any platform fee are calculated at checkout.
            </p>
            <div className="flex flex-col gap-2">
              <Button asChild block onClick={onClose}>
                <Link href="/checkout">Proceed to checkout</Link>
              </Button>
              <Button variant="ghost" block onClick={onClose}>
                Continue shopping
              </Button>
            </div>
          </div>
        ) : null
      }
    >
      {lines.length === 0 ? (
        <EmptyState
          variant="inline"
          icon={<ShoppingBag className="h-6 w-6" aria-hidden="true" />}
          title="Your cart is empty"
          description="Browse the marketplace or visit a store you follow to find something you like."
          action={
            <Button asChild onClick={onClose}>
              <Link href="/products">Explore products</Link>
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-neutral-200">
          <AnimatePresence initial={false}>
            {lines.map((line) => (
              <motion.li
                key={line.id}
                layout
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
                className="overflow-hidden"
              >
                <div className="flex gap-3.5 px-5 py-4">
                  <Link
                    href={`/product/${line.productSlug}`}
                    onClick={onClose}
                    className="relative h-20 w-16 shrink-0 overflow-hidden rounded-md bg-neutral-100"
                  >
                    {line.imageUrl ? (
                      <Image
                        src={line.imageUrl}
                        alt={line.imageAlt}
                        fill
                        sizes="64px"
                        className="object-cover"
                      />
                    ) : null}
                  </Link>

                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <Link
                      href={`/product/${line.productSlug}`}
                      onClick={onClose}
                      className="line-clamp-2 text-sm font-medium leading-snug hover:underline"
                    >
                      {line.name}
                    </Link>
                    {line.variantName ? (
                      <span className="text-xs text-neutral-500">
                        {line.variantName}
                      </span>
                    ) : null}
                    <span className="text-sm tabular-nums">
                      {formatMoney(line.unitPrice)}
                    </span>

                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <QuantityStepper
                        size="sm"
                        value={line.quantity}
                        max={line.maxQuantity}
                        onChange={(next) => setQuantity(line.id, next)}
                      />
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${line.name} from cart`}
                        onClick={() => remove(line.id)}
                        className="text-neutral-400 hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      {lines.length > 0 ? (
        <>
          <Separator />
          <p className="px-5 py-4 text-xs leading-relaxed text-neutral-500">
            {itemCount === 1 ? "1 item" : `${itemCount} items`} from{" "}
            <span className="font-medium text-ink">{storeName}</span>. Orders
            are placed with one seller at a time.
          </p>
        </>
      ) : null}
    </DrawerContent>
  );
}
