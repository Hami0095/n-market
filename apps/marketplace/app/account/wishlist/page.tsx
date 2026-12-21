"use client";

import type {
  ProductCard as ProductCardData,
  StoreCard as StoreCardData,
} from "@marketplace/types";
import {
  Button,
  EmptyState,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@marketplace/ui";
import { useQuery } from "@tanstack/react-query";
import { Heart, Store } from "lucide-react";
import Link from "next/link";
import {
  ProductGrid,
  ProductGridSkeleton,
} from "../../../components/marketing/product-grid";
import {
  StoreCard,
  StoreCardSkeleton,
} from "../../../components/marketing/store-card";
import { productsApi, storesApi } from "../../../lib/api";
import { useWishlist } from "../../../lib/state/wishlist";

/**
 * Wishlist and saved stores.
 *
 * Saved items are held locally, so this page resolves each saved id against
 * the catalogue — an item the seller has since removed simply drops out rather
 * than rendering as a broken card.
 */
export default function WishlistPage() {
  const { productIds, storeUsernames, ready } = useWishlist();

  const productsQuery = useQuery({
    queryKey: ["wishlist-products", productIds],
    enabled: ready && productIds.length > 0,
    queryFn: async (): Promise<ProductCardData[]> => {
      const page = await productsApi.listProducts({ pageSize: 100 });
      return page.items.filter((product) => productIds.includes(product.id));
    },
  });

  const storesQuery = useQuery({
    queryKey: ["saved-stores", storeUsernames],
    enabled: ready && storeUsernames.length > 0,
    queryFn: async (): Promise<StoreCardData[]> => {
      const page = await storesApi.listStores({ pageSize: 100 });
      return page.items.filter((store) =>
        storeUsernames.includes(store.username),
      );
    },
  });

  return (
    <div>
      <header className="pb-4">
        <h2 className="text-sm font-medium">Saved</h2>
        <p className="mt-0.5 text-xs text-neutral-500">
          Products and stores you have kept for later.
        </p>
      </header>

      <Tabs defaultValue="products">
        <TabsList>
          <TabsTrigger
            value="products"
            count={ready ? productIds.length : undefined}
          >
            Products
          </TabsTrigger>
          <TabsTrigger
            value="stores"
            count={ready ? storeUsernames.length : undefined}
          >
            Stores
          </TabsTrigger>
        </TabsList>

        <TabsContent value="products">
          {!ready || productsQuery.isPending ? (
            productIds.length === 0 && ready ? (
              <EmptyState
                icon={<Heart className="h-6 w-6" aria-hidden="true" />}
                title="Nothing saved yet"
                description="Tap the heart on any product to keep it here for later."
                action={
                  <Button asChild>
                    <Link href="/products">Explore products</Link>
                  </Button>
                }
              />
            ) : (
              <ProductGridSkeleton count={8} columns={3} />
            )
          ) : (productsQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={<Heart className="h-6 w-6" aria-hidden="true" />}
              title="Nothing saved yet"
              description="Tap the heart on any product to keep it here for later."
              action={
                <Button asChild>
                  <Link href="/products">Explore products</Link>
                </Button>
              }
            />
          ) : (
            <ProductGrid products={productsQuery.data ?? []} columns={3} />
          )}
        </TabsContent>

        <TabsContent value="stores">
          {!ready || (storeUsernames.length > 0 && storesQuery.isPending) ? (
            storeUsernames.length === 0 && ready ? (
              <SavedStoresEmpty />
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 3 }, (_, index) => (
                  <StoreCardSkeleton key={index} />
                ))}
              </div>
            )
          ) : (storesQuery.data ?? []).length === 0 ? (
            <SavedStoresEmpty />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {(storesQuery.data ?? []).map((store) => (
                <StoreCard key={store.id} store={store} />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function SavedStoresEmpty() {
  return (
    <EmptyState
      icon={<Store className="h-6 w-6" aria-hidden="true" />}
      title="No saved stores"
      description="Save a store to find its new arrivals quickly."
      action={
        <Button asChild>
          <Link href="/stores">Discover stores</Link>
        </Button>
      }
    />
  );
}
