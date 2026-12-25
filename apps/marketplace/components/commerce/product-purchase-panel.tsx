"use client";

import type { ProductDetail, ProductVariant } from "@marketplace/types";
import {
  Badge,
  Button,
  RadioCard,
  RadioGroup,
  Separator,
  cn,
  toast,
} from "@marketplace/ui";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ShoppingBag, Truck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { discountPercent, formatMoney } from "../../lib/format";
import { useCart } from "../../lib/state/cart";
import { QuantityStepper } from "./quantity-stepper";

/**
 * Purchase controls for a product.
 *
 * Every price and stock figure shown here comes from the server. The client
 * never computes a price, and "Buy now" places nothing on its own — it adds to
 * the cart and sends the customer to checkout, where the server prices the
 * order.
 */
export function ProductPurchasePanel({ product }: { product: ProductDetail }) {
  const router = useRouter();
  const { add } = useCart();

  const [variantId, setVariantId] = useState<string | null>(
    product.variants.find((variant) => variant.available)?.id ?? null,
  );
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);

  const variant: ProductVariant | null =
    product.variants.find((candidate) => candidate.id === variantId) ?? null;

  const needsVariant = product.variants.length > 0 && !variant;
  const price = variant?.price ?? product.price;
  const stock = variant ? variant.stockOnHand : product.stockOnHand;
  const available = variant ? variant.available : product.available;
  const discount = discountPercent(price, product.compareAtPrice);
  const optionName =
    Object.keys(product.variants[0]?.options ?? {})[0] ?? "Option";

  function handleAdd(thenCheckout: boolean) {
    const result = add(product, variant, quantity);

    if (!result.ok) {
      if (result.reason === "MIXED_STORE") {
        toast.error("One seller per order", {
          description: `Your cart already has items from ${result.currentStoreName}. Check out or empty your cart before adding from another store.`,
        });
      } else {
        toast.error("Out of stock", {
          description: "This item is no longer available.",
        });
      }
      return;
    }

    if (thenCheckout) {
      router.push("/checkout");
      return;
    }

    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1800);
    toast.success("Added to cart", {
      description: `${product.name}${variant ? ` · ${variant.name}` : ""}`,
    });
  }

  return (
    <div className="flex flex-col">
      <div className="flex items-start justify-between gap-4">
        <div>
          <a
            href={`/creator/${product.store.username}`}
            className="inline-block rounded-full bg-lilac px-3 py-1.5 text-sm font-bold tracking-tight text-ink hover:underline"
          >
            {product.store.name}
          </a>
          <h1
            className="mt-4 text-headline font-bold text-balance [overflow-wrap:anywhere]"
            style={{ letterSpacing: "-0.066em" }}
          >
            {product.name}
          </h1>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
        <span className="text-2xl font-bold tracking-tight tabular-nums text-ink">
          {formatMoney(price)}
        </span>
        {product.compareAtPrice ? (
          <span className="text-sm text-neutral-400 line-through tabular-nums">
            {formatMoney(product.compareAtPrice)}
          </span>
        ) : null}
        {discount ? (
          <Badge variant="lime" size="sm">
            {discount}% off
          </Badge>
        ) : null}
      </div>

      {/* Stock state ------------------------------------------------- */}
      <div className="mt-3">
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={`${variantId}-${available}-${stock}`}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className={cn(
              "flex items-center gap-2 text-sm font-bold before:size-2.5 before:rounded-full",
              !available
                ? "text-danger before:bg-coral"
                : stock <= 5
                  ? "text-warning before:bg-coral"
                  : "text-success before:bg-lime before:ring-1 before:ring-ink",
            )}
          >
            {!available
              ? "Out of stock"
              : stock <= 5
                ? `Only ${stock} left`
                : "In stock"}
          </motion.p>
        </AnimatePresence>
      </div>

      {/* Variants ----------------------------------------------------- */}
      {product.variants.length > 0 ? (
        <fieldset className="mt-6 min-w-0">
          <legend className="text-sm font-bold">{optionName}</legend>
          <RadioGroup
            value={variantId ?? ""}
            onValueChange={(next) => {
              setVariantId(next);
              setQuantity(1);
            }}
            className="mt-2.5 flex flex-wrap gap-2"
            aria-label={optionName}
          >
            {product.variants.map((candidate) => (
              <RadioCard
                key={candidate.id}
                value={candidate.id}
                label={candidate.name}
                disabled={!candidate.available}
                className={cn(
                  "w-auto min-w-14 items-center justify-center rounded-full px-4 py-2.5",
                  !candidate.available && "line-through",
                )}
              />
            ))}
          </RadioGroup>
          {needsVariant ? (
            <p className="mt-2 text-xs text-neutral-500">
              Choose a {optionName.toLowerCase()} to continue.
            </p>
          ) : null}
        </fieldset>
      ) : null}

      {/* Quantity and actions ----------------------------------------- */}
      <div className="mt-7 flex flex-wrap items-center gap-3">
        <QuantityStepper
          value={quantity}
          max={Math.max(1, stock)}
          onChange={setQuantity}
        />
        <Button
          size="lg"
          disabled={!available || needsVariant}
          onClick={() => handleAdd(false)}
          className="min-w-40 flex-1 [&_svg]:text-lime"
        >
          <AnimatePresence mode="wait" initial={false}>
            {justAdded ? (
              <motion.span
                key="added"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="inline-flex items-center gap-2"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                Added
              </motion.span>
            ) : (
              <motion.span
                key="add"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="inline-flex items-center gap-2"
              >
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                Add to cart
              </motion.span>
            )}
          </AnimatePresence>
        </Button>
      </div>

      <Button
        variant="outline"
        size="lg"
        block
        className="mt-3 bg-lime hover:bg-lime-dark"
        disabled={!available || needsVariant}
        onClick={() => handleAdd(true)}
      >
        Buy now
      </Button>

      <Separator className="my-7" />

      <div className="flex items-start gap-3 rounded-lg bg-lilac/35 p-4 text-sm text-neutral-600">
        <Truck
          className="mt-0.5 size-5 shrink-0 text-ink"
          aria-hidden="true"
        />
        <p className="leading-relaxed">
          Dispatched by {product.store.name}. Delivery charges and estimated
          arrival are confirmed at checkout, based on your city.
        </p>
      </div>
    </div>
  );
}
