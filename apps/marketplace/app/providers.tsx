"use client";

import { MotionProvider, Toaster, TooltipProvider } from "@marketplace/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { CartProvider } from "../lib/state/cart";
import { WishlistProvider } from "../lib/state/wishlist";

/**
 * Client-side providers for the marketplace.
 *
 * The QueryClient is created inside state so each browser session gets its own
 * instance and no cache is shared between users during server rendering.
 */
export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Catalogue data changes slowly; avoid refetching on every focus.
            staleTime: 60_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <MotionProvider>
        <TooltipProvider delayDuration={200} skipDelayDuration={400}>
          <CartProvider>
            <WishlistProvider>
              {children}
              <Toaster />
            </WishlistProvider>
          </CartProvider>
        </TooltipProvider>
      </MotionProvider>
    </QueryClientProvider>
  );
}
