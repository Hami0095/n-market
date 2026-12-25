"use client";

import type { ProductCard as ProductCardData } from "@marketplace/types";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  cn,
  initialsFrom,
} from "@marketplace/ui";
import Image from "next/image";
import Link from "next/link";
import { discountPercent, formatMoney } from "../../lib/format";
import { FollowButton } from "./follow-button";
import { WishlistButton } from "./wishlist-button";

const BADGE_LABEL: Record<NonNullable<ProductCardData["badge"]>, string> = {
  NEW: "New",
  TRENDING: "Trending",
  LOW_STOCK: "Few left",
};

/**
 * Product card.
 *
 * The image links to the product page. The seller handle row below the image
 * links to that seller's page — the two are separate interactive elements so a
 * tap on the handle never navigates to the product.
 */
export function ProductCard({
  product,
  priority = false,
  showStore = true,
  className,
}: {
  product: ProductCardData;
  /** Set on the first row so the largest images are not lazy-loaded. */
  priority?: boolean;
  showStore?: boolean;
  className?: string;
}) {
  const discount = discountPercent(product.price, product.compareAtPrice);

  return (
    <article className={cn("group relative min-w-0", className)}>
      {/* ---- image → product page ---- */}
      <Link
        href={`/product/${product.slug}`}
        className="block rounded-xl"
      >
        <div className="relative aspect-[4/5] overflow-hidden rounded-[1.1rem] bg-neutral-100 ring-1 ring-ink/10 transition-shadow duration-300 group-hover:shadow-raised group-hover:ring-ink sm:rounded-xl">
          {product.imageUrl ? (
            <Image
              src={product.imageUrl}
              alt={product.imageAlt}
              fill
              priority={priority}
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              className={cn(
                "object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
                "motion-safe:group-hover:scale-105",
                !product.available && "opacity-60",
              )}
            />
          ) : (
            <div className="grid h-full place-items-center text-xs text-neutral-400">
              No image
            </div>
          )}

          <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex items-start justify-between gap-2">
            <div className="flex flex-col items-start gap-1.5">
              {discount ? (
                <Badge variant="lime" size="sm">
                  {discount}% off
                </Badge>
              ) : null}
              {product.badge ? (
                <Badge
                  variant={product.badge === "LOW_STOCK" ? "warning" : "ink"}
                  size="sm"
                >
                  {BADGE_LABEL[product.badge]}
                </Badge>
              ) : null}
            </div>
          </div>

          {!product.available ? (
            <div className="absolute inset-x-0 bottom-0 bg-ink/80 py-2 text-center text-xs font-medium text-canvas backdrop-blur-sm">
              Out of stock
            </div>
          ) : null}
        </div>
      </Link>

      {/* ---- seller handle → creator page ---- */}
      {showStore ? (
        <div className="mt-3 flex items-center gap-2">
          <Link
            href={`/creator/${product.store.username}`}
            className="flex min-w-0 flex-1 items-center gap-2 group/seller"
          >
            <Avatar size="xs" shape="circle">
              {product.store.logoUrl ? (
                <AvatarImage
                  src={product.store.logoUrl}
                  alt={product.store.name}
                />
              ) : null}
              <AvatarFallback>
                {initialsFrom(product.store.name)}
              </AvatarFallback>
            </Avatar>
            <span className="truncate text-xs font-medium text-neutral-500 transition-colors group-hover/seller:text-ink">
              @{product.store.username}
            </span>
          </Link>
          <FollowButton username={product.store.username} variant="icon" />
        </div>
      ) : null}

      {/* ---- product name + price → product page ---- */}
      <Link
        href={`/product/${product.slug}`}
        className={cn(
          "flex flex-col gap-1 rounded-sm",
          showStore ? "mt-1.5" : "mt-3",
        )}
      >
        <h3 className="line-clamp-2 text-base font-bold leading-tight tracking-[-0.035em] text-ink sm:text-lg">
          {product.name}
        </h3>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-sm font-bold tabular-nums tracking-tight text-ink sm:text-base">
            {formatMoney(product.price)}
          </span>
          {product.compareAtPrice ? (
            <span className="text-xs text-neutral-400 line-through tabular-nums">
              {formatMoney(product.compareAtPrice)}
            </span>
          ) : null}
        </div>
      </Link>

      {/* Sits above the image so it can be pressed without navigating. */}
      <WishlistButton
        productId={product.id}
        productName={product.name}
        className={cn(
          "absolute right-2.5 top-2.5 z-10",
          "opacity-100 transition-opacity duration-200",
          "rounded-full bg-canvas text-ink shadow-subtle hover:bg-pink",
        )}
      />
    </article>
  );
}

/** Matching skeleton. Same dimensions as the card, so nothing shifts. */
export function ProductCardSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="aspect-[4/5] animate-pulse rounded-xl bg-neutral-200/70" />
      <div className="mt-3 space-y-2">
        <div className="h-2.5 w-20 animate-pulse rounded bg-neutral-200/70" />
        <div className="h-3.5 w-full animate-pulse rounded bg-neutral-200/70" />
        <div className="h-3.5 w-24 animate-pulse rounded bg-neutral-200/70" />
      </div>
    </div>
  );
}
