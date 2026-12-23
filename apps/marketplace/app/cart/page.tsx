"use client";

import { Button, Card, EmptyState, Separator } from "@marketplace/ui";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ShoppingBag, Trash2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { QuantityStepper } from "../../components/commerce/quantity-stepper";
import { formatMoney, pluralize } from "../../lib/format";
import { useCart } from "../../lib/state/cart";

/**
 * Cart page.
 *
 * The summary here is indicative. Delivery, any platform fee and the final
 * total are returned by the server at checkout, which re-prices every line.
 */
export default function CartPage() {
  const {
    lines,
    subtotal,
    itemCount,
    storeName,
    storeUsername,
    setQuantity,
    remove,
    clear,
    ready,
  } = useCart();

  if (!ready) {
    return (
      <div className="page-shell py-14">
        <div className="h-8 w-40 animate-pulse rounded bg-neutral-200/70" />
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="page-shell py-14">
        <h1 className="text-headline font-medium tracking-tight">Your cart</h1>
        <EmptyState
          className="mt-8"
          icon={<ShoppingBag className="h-6 w-6" aria-hidden="true" />}
          title="Your cart is empty"
          description="Once you add something, it will stay here — even if you close the tab."
          action={
            <Button asChild>
              <Link href="/products">Explore products</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="page-shell py-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-headline font-medium tracking-tight">
            Your cart
          </h1>
          <p className="mt-2 text-sm text-neutral-500">
            {pluralize(itemCount, "item")} from{" "}
            <Link
              href={`/creator/${storeUsername}`}
              className="font-medium text-ink underline decoration-neutral-300 underline-offset-2 hover:decoration-ink"
            >
              {storeName}
            </Link>
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={clear}>
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          Empty cart
        </Button>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_22rem] lg:gap-14">
        <section aria-label="Cart items">
          <ul className="divide-y divide-neutral-200 border-y border-neutral-200">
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
                  <div className="flex gap-4 py-5 sm:gap-5">
                    <Link
                      href={`/product/${line.productSlug}`}
                      className="relative h-28 w-22 shrink-0 overflow-hidden rounded-md bg-neutral-100 sm:h-32 sm:w-26"
                    >
                      {line.imageUrl ? (
                        <Image
                          src={line.imageUrl}
                          alt={line.imageAlt}
                          fill
                          sizes="104px"
                          className="object-cover"
                        />
                      ) : null}
                    </Link>

                    <div className="flex min-w-0 flex-1 flex-col">
                      <Link
                        href={`/product/${line.productSlug}`}
                        className="text-sm font-medium leading-snug hover:underline sm:text-base"
                      >
                        {line.name}
                      </Link>
                      {line.variantName ? (
                        <p className="mt-1 text-xs text-neutral-500">
                          {line.variantName}
                        </p>
                      ) : null}
                      <p className="mt-1 text-sm tabular-nums text-neutral-600">
                        {formatMoney(line.unitPrice)} each
                      </p>

                      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-3">
                        <QuantityStepper
                          value={line.quantity}
                          max={line.maxQuantity}
                          onChange={(next) => setQuantity(line.id, next)}
                        />
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-medium tabular-nums">
                            {formatMoney({
                              amount: String(
                                Number(line.unitPrice.amount) * line.quantity,
                              ),
                              currency: "PKR",
                            })}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Remove ${line.name}`}
                            onClick={() => remove(line.id)}
                            className="text-neutral-400 hover:text-danger"
                          >
                            <Trash2
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>

          <Button asChild variant="ghost" size="sm" className="mt-5">
            <Link href="/products">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Continue shopping
            </Link>
          </Button>
        </section>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Card variant="raised" padding="lg">
            <h2 className="text-sm font-medium">Order summary</h2>
            <Separator className="my-4" />
            <dl className="space-y-2.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-neutral-500">Subtotal</dt>
                <dd className="tabular-nums">{formatMoney(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Delivery</dt>
                <dd className="text-neutral-400">Calculated at checkout</dd>
              </div>
            </dl>
            <Separator className="my-4" />
            <p className="text-xs leading-relaxed text-neutral-500">
              Your final total, including delivery and any platform fee, is
              confirmed by us at checkout once you enter your city.
            </p>
            <Button asChild block size="lg" className="mt-5">
              <Link href="/checkout">Proceed to checkout</Link>
            </Button>
          </Card>
        </aside>
      </div>
    </div>
  );
}
