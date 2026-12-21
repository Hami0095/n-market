"use client";

import type {
  CartLine,
  ProductDetail,
  ProductVariant,
} from "@marketplace/types";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { pkr } from "../format";
import { usePersistedState } from "./use-persisted-state";

const STORAGE_KEY = "marketplace.cart.v1";

export type AddToCartResult =
  | { ok: true }
  | { ok: false; reason: "OUT_OF_STOCK" }
  | { ok: false; reason: "MIXED_STORE"; currentStoreName: string };

type CartContextValue = {
  lines: CartLine[];
  /** Total item count, used for the navbar badge. */
  itemCount: number;
  /**
   * Running subtotal for display only. The server re-prices every line at
   * checkout; this figure is never sent to it.
   */
  subtotal: ReturnType<typeof pkr>;
  /** The one store this cart belongs to, or null when the cart is empty. */
  storeUsername: string | null;
  storeName: string | null;
  ready: boolean;
  add: (
    product: ProductDetail,
    variant: ProductVariant | null,
    quantity: number,
  ) => AddToCartResult;
  setQuantity: (lineId: string, quantity: number) => void;
  remove: (lineId: string) => void;
  clear: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

function parseLines(raw: unknown): CartLine[] | null {
  if (!Array.isArray(raw)) return null;
  // Shallow shape check — enough to reject stale or tampered storage without
  // trusting any of it for pricing, which the server owns.
  const valid = raw.filter(
    (line): line is CartLine =>
      typeof line === "object" &&
      line !== null &&
      typeof (line as CartLine).id === "string" &&
      typeof (line as CartLine).productId === "string" &&
      Number.isInteger((line as CartLine).quantity),
  );
  return valid;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines, ready] = usePersistedState<CartLine[]>(
    STORAGE_KEY,
    [],
    parseLines,
  );

  const add = useCallback<CartContextValue["add"]>(
    (product, variant, quantity) => {
      const available = variant ? variant.available : product.available;
      if (!available) return { ok: false, reason: "OUT_OF_STOCK" };

      let result: AddToCartResult = { ok: true };

      setLines((current) => {
        // MVP constraint: one seller per order. Checkout, delivery fees and
        // settlement all assume a single seller.
        const existingStore = current[0]?.store;
        if (
          existingStore &&
          existingStore.username !== product.store.username
        ) {
          result = {
            ok: false,
            reason: "MIXED_STORE",
            currentStoreName: existingStore.name,
          };
          return current;
        }

        const lineId = `${product.id}:${variant?.id ?? "default"}`;
        const maxQuantity = variant ? variant.stockOnHand : product.stockOnHand;
        const existing = current.find((line) => line.id === lineId);

        if (existing) {
          const next = Math.min(existing.quantity + quantity, maxQuantity);
          return current.map((line) =>
            line.id === lineId ? { ...line, quantity: next } : line,
          );
        }

        const primary = product.images[0];
        const newLine: CartLine = {
          id: lineId,
          productId: product.id,
          productSlug: product.slug,
          variantId: variant?.id ?? null,
          name: product.name,
          variantName: variant?.name ?? null,
          unitPrice: variant?.price ?? product.price,
          quantity: Math.min(quantity, maxQuantity),
          imageUrl: primary?.url ?? null,
          imageAlt: primary?.alt ?? product.name,
          store: product.store,
          available: true,
          maxQuantity,
        };
        return [...current, newLine];
      });

      return result;
    },
    [setLines],
  );

  const setQuantity = useCallback<CartContextValue["setQuantity"]>(
    (lineId, quantity) => {
      setLines((current) =>
        quantity <= 0
          ? current.filter((line) => line.id !== lineId)
          : current.map((line) =>
              line.id === lineId
                ? { ...line, quantity: Math.min(quantity, line.maxQuantity) }
                : line,
            ),
      );
    },
    [setLines],
  );

  const remove = useCallback<CartContextValue["remove"]>(
    (lineId) =>
      setLines((current) => current.filter((line) => line.id !== lineId)),
    [setLines],
  );

  const clear = useCallback(() => setLines([]), [setLines]);

  const value = useMemo<CartContextValue>(() => {
    const itemCount = lines.reduce((total, line) => total + line.quantity, 0);
    const subtotal = lines.reduce(
      (total, line) => total + Number(line.unitPrice.amount) * line.quantity,
      0,
    );
    return {
      lines,
      itemCount,
      subtotal: pkr(subtotal),
      storeUsername: lines[0]?.store.username ?? null,
      storeName: lines[0]?.store.name ?? null,
      ready,
      add,
      setQuantity,
      remove,
      clear,
    };
  }, [lines, ready, add, setQuantity, remove, clear]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside a CartProvider.");
  return context;
}
