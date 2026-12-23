"use client";

import type { ProductDetail } from "@marketplace/types";
import {
  Button,
  Card,
  LoadingRegion,
  Skeleton,
  type SectionData,
} from "@marketplace/ui";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CircleAlert } from "lucide-react";
import Link from "next/link";
import { BrandStudio } from "../../../components/brand/brand-studio";
import { productsApi, sellerApi, storefrontApi } from "../../../lib/api";
import { config } from "../../../lib/config";

/**
 * Brand studio page.
 *
 * Loads the draft configuration, the store and the seller's own products, and
 * hands all three to the studio. The preview is built from real products so a
 * seller sees their own catalogue, not samples.
 */
export default function BrandPage() {
  const store = useQuery({
    queryKey: ["seller-store"],
    queryFn: () => sellerApi.getMyStore(),
  });

  const storefront = useQuery({
    queryKey: ["storefront-config"],
    queryFn: () => storefrontApi.getStorefrontConfig(),
    retry: false,
  });

  const products = useQuery({
    queryKey: ["seller-products", "brand-preview"],
    queryFn: () => productsApi.listMyProducts({ status: "PUBLISHED" }),
  });

  const categories = useQuery({
    queryKey: ["seller-categories"],
    queryFn: () => productsApi.listCategories(),
  });

  return (
    <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-10">
      <Link
        href="/settings"
        className="inline-flex items-center gap-1.5 text-xs text-neutral-500 underline-offset-4 hover:text-ink hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Settings
      </Link>
      <h1 className="mt-3 text-title font-medium tracking-tight">
        Your storefront
      </h1>
      <p className="mt-1.5 max-w-prose text-sm leading-relaxed text-neutral-500">
        Choose a theme, set your colours and arrange your homepage. Nothing here
        is public until you publish it.
      </p>

      {storefront.isPending || store.isPending ? (
        <div className="mt-8">
          <LoadingRegion label="Loading your storefront">
            <div className="grid gap-3">
              <Skeleton className="h-9 w-48" />
              <Skeleton className="h-64 w-full" />
            </div>
          </LoadingRegion>
        </div>
      ) : storefront.isError || !storefront.data || !store.data ? (
        <Card padding="lg" className="mt-8">
          <p className="flex items-center gap-2 text-sm font-medium">
            <CircleAlert className="h-4 w-4 text-danger" aria-hidden="true" />
            We couldn&rsquo;t load your storefront
          </p>
          <p className="mt-2 text-sm leading-relaxed text-neutral-600">
            {storefront.error instanceof Error
              ? storefront.error.message
              : "Your store may not exist yet. Finish setting it up first."}
          </p>
          <div className="mt-4 flex gap-2">
            <Button size="sm" onClick={() => void storefront.refetch()}>
              Try again
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link href="/onboarding">Set up your store</Link>
            </Button>
          </div>
        </Card>
      ) : (
        <div className="mt-8">
          <BrandStudio
            state={storefront.data}
            storefrontUrl={config.storefrontUrl(store.data.username)}
            logoUrl={store.data.logoUrl}
            coverImageUrl={store.data.coverImageUrl}
            data={
              {
                products: (products.data ?? []).map(toPreviewProduct),
                newArrivals: (products.data ?? []).map(toPreviewProduct),
                bestSellers: [],
                categories: (categories.data ?? []).map((category) => ({
                  id: category.id,
                  name: category.name,
                  slug: category.slug,
                })),
                storeName: store.data.name,
                storeBio: store.data.bio,
                coverImageUrl: store.data.coverImageUrl ?? null,
                productHref: () => "#",
                categoryHref: () => "#",
              } satisfies SectionData
            }
          />
        </div>
      )}
    </div>
  );
}

function toPreviewProduct(product: ProductDetail) {
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    imageUrl: product.images[0]?.url ?? null,
    price: product.price,
    compareAtPrice: product.compareAtPrice,
  };
}
