"use client";

import type { StoreCard as StoreCardData } from "@marketplace/types";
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
import { pluralize } from "../../lib/format";

/**
 * Storefront card.
 *
 * Leads with the seller's cover image and logo so each store reads as its own
 * brand rather than a row in a directory.
 */
export function StoreCard({
  store,
  className,
  priority = false,
}: {
  store: StoreCardData;
  className?: string;
  priority?: boolean;
}) {
  return (
    <Link
      href={`/creator/${store.username}`}
      className={cn(
        "group block overflow-hidden rounded-lg border border-neutral-200 bg-surface shadow-subtle",
        "transition-[border-color,box-shadow,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
        "hover:border-neutral-300 hover:shadow-raised motion-safe:hover:-translate-y-0.5",
        className,
      )}
    >
      <div className="relative aspect-[16/7] overflow-hidden bg-neutral-100">
        {store.coverImageUrl ? (
          <Image
            src={store.coverImageUrl}
            alt=""
            fill
            priority={priority}
            sizes="(max-width: 640px) 90vw, (max-width: 1024px) 45vw, 30vw"
            className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:scale-105"
          />
        ) : null}
        {store.isNew ? (
          <Badge variant="lime" size="sm" className="absolute left-3 top-3">
            New brand
          </Badge>
        ) : null}
      </div>

      <div className="p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <Avatar
            size="md"
            shape="squircle"
            className="-mt-10 border-2 border-surface"
          >
            {store.logoUrl ? <AvatarImage src={store.logoUrl} alt="" /> : null}
            <AvatarFallback>{initialsFrom(store.name)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sm font-medium text-ink">
              {store.name}
            </h3>
            <p className="truncate text-xs text-neutral-500">
              @{store.username}
              {store.city ? ` · ${store.city}` : ""}
            </p>
          </div>
        </div>

        {store.bio ? (
          <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-neutral-500">
            {store.bio}
          </p>
        ) : null}

        <p className="mt-3 text-xs text-neutral-400 tabular-nums">
          {pluralize(store.productCount, "product")}
        </p>
      </div>
    </Link>
  );
}

export function StoreCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="overflow-hidden rounded-lg border border-neutral-200 bg-surface"
    >
      <div className="aspect-[16/7] animate-pulse bg-neutral-200/70" />
      <div className="space-y-3 p-5">
        <div className="h-3.5 w-32 animate-pulse rounded bg-neutral-200/70" />
        <div className="h-3 w-full animate-pulse rounded bg-neutral-200/70" />
        <div className="h-3 w-2/3 animate-pulse rounded bg-neutral-200/70" />
      </div>
    </div>
  );
}
