"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { usePersistedState } from "./use-persisted-state";

const PRODUCTS_KEY = "marketplace.wishlist.v1";
const STORES_KEY = "marketplace.savedStores.v1";

type WishlistContextValue = {
  productIds: string[];
  storeUsernames: string[];
  ready: boolean;
  hasProduct: (productId: string) => boolean;
  toggleProduct: (productId: string) => boolean;
  hasStore: (username: string) => boolean;
  toggleStore: (username: string) => boolean;
};

const WishlistContext = createContext<WishlistContextValue | null>(null);

function parseIds(raw: unknown): string[] | null {
  return Array.isArray(raw)
    ? raw.filter((id): id is string => typeof id === "string")
    : null;
}

/**
 * Wishlist and saved stores.
 *
 * Held locally so a guest can use both without an account. Once the
 * `/users/me/wishlist` endpoints land, a signed-in session should merge this
 * local list into the server's and then read from the server.
 */
export function WishlistProvider({ children }: { children: ReactNode }) {
  const [productIds, setProductIds, productsReady] = usePersistedState<
    string[]
  >(PRODUCTS_KEY, [], parseIds);
  const [storeUsernames, setStoreUsernames, storesReady] = usePersistedState<
    string[]
  >(STORES_KEY, [], parseIds);

  const toggleProduct = useCallback(
    (productId: string) => {
      let added = false;
      setProductIds((current) => {
        added = !current.includes(productId);
        return added
          ? [...current, productId]
          : current.filter((id) => id !== productId);
      });
      return added;
    },
    [setProductIds],
  );

  const toggleStore = useCallback(
    (username: string) => {
      let added = false;
      setStoreUsernames((current) => {
        added = !current.includes(username);
        return added
          ? [...current, username]
          : current.filter((entry) => entry !== username);
      });
      return added;
    },
    [setStoreUsernames],
  );

  const value = useMemo<WishlistContextValue>(
    () => ({
      productIds,
      storeUsernames,
      ready: productsReady && storesReady,
      hasProduct: (productId) => productIds.includes(productId),
      toggleProduct,
      hasStore: (username) => storeUsernames.includes(username),
      toggleStore,
    }),
    [
      productIds,
      storeUsernames,
      productsReady,
      storesReady,
      toggleProduct,
      toggleStore,
    ],
  );

  return (
    <WishlistContext.Provider value={value}>
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist(): WishlistContextValue {
  const context = useContext(WishlistContext);
  if (!context) {
    throw new Error("useWishlist must be used inside a WishlistProvider.");
  }
  return context;
}
