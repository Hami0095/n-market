"use client";

import type { PublicContentPost } from "@marketplace/types";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogPresence,
  cn,
  formatMoney,
} from "@marketplace/ui";
import { ChevronLeft, ChevronRight, ShoppingBag } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

/**
 * A seller's content on their own storefront.
 *
 * The point of the section: the pictures a seller already made on Instagram do
 * the selling, and the products they tagged are one tap away. A post with
 * nothing purchasable tagged still reads as a picture with a caption — it just
 * does not pretend to be shoppable.
 *
 * Styling follows the active storefront theme through the `--store-*` custom
 * properties, so this section belongs to the seller's brand rather than to the
 * marketplace chrome.
 */
export function StorefrontContent({
  posts,
  storeName,
}: {
  posts: PublicContentPost[];
  storeName: string;
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  // A store with no content renders nothing at all, not an empty heading.
  if (posts.length === 0) return null;

  const open = openIndex !== null ? posts[openIndex] : undefined;

  return (
    <section aria-labelledby="storefront-content-heading">
      <div className="mb-5">
        <h2
          id="storefront-content-heading"
          className="text-xl font-medium tracking-tight"
          style={{ color: "var(--store-foreground)" }}
        >
          From {storeName}
        </h2>
        <p className="mt-1 text-sm" style={{ color: "var(--store-muted)" }}>
          Tap a photo to shop what is in it.
        </p>
      </div>

      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
        {posts.map((post, index) => {
          const cover = post.images[0];
          const shoppable = post.productTags.length > 0;
          return (
            <li key={post.id}>
              <button
                type="button"
                onClick={() => setOpenIndex(index)}
                className="group relative block aspect-4/5 w-full overflow-hidden rounded-lg bg-neutral-100"
                aria-label={
                  shoppable
                    ? `${post.headline ?? "Post"} — shop ${post.productTags.length} products`
                    : (post.headline ?? "Post")
                }
              >
                {cover ? (
                  <Image
                    src={cover.url}
                    alt={post.headline ?? post.caption?.slice(0, 120) ?? ""}
                    fill
                    sizes="(min-width: 1024px) 23vw, 48vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                ) : null}

                {post.images.length > 1 ? (
                  <span className="absolute right-2 top-2 rounded bg-black/55 px-1.5 py-0.5 text-2xs font-medium text-white">
                    {post.images.length}
                  </span>
                ) : null}

                {shoppable ? (
                  <span className="absolute inset-x-2 bottom-2 flex items-center justify-center gap-1.5 rounded-md bg-white/92 py-1.5 text-xs font-medium text-neutral-900 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                    <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                    Shop the look
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>

      <Dialog
        open={openIndex !== null}
        onOpenChange={(next) => {
          if (!next) setOpenIndex(null);
        }}
      >
        <DialogPresence open={openIndex !== null}>
          <DialogContent
            title={open?.headline ?? "Shop this post"}
            className="max-w-4xl"
          >
            {open ? (
              <PostDetail
                post={open}
                hasPrevious={openIndex !== null && openIndex > 0}
                hasNext={openIndex !== null && openIndex < posts.length - 1}
                onPrevious={() =>
                  setOpenIndex((current) =>
                    current === null ? null : Math.max(0, current - 1),
                  )
                }
                onNext={() =>
                  setOpenIndex((current) =>
                    current === null
                      ? null
                      : Math.min(posts.length - 1, current + 1),
                  )
                }
              />
            ) : null}
          </DialogContent>
        </DialogPresence>
      </Dialog>
    </section>
  );
}

/** One post, opened: the pictures, the words, and what it sells. */
function PostDetail({
  post,
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
}: {
  post: PublicContentPost;
  hasPrevious: boolean;
  hasNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
}) {
  const [imageIndex, setImageIndex] = useState(0);
  const image = post.images[Math.min(imageIndex, post.images.length - 1)];

  return (
    <div className="grid gap-6 sm:grid-cols-[1.1fr_1fr]">
      <div>
        <div className="relative aspect-4/5 w-full overflow-hidden rounded-lg bg-neutral-100">
          {image ? (
            <Image
              src={image.url}
              alt={post.headline ?? post.caption?.slice(0, 120) ?? ""}
              fill
              sizes="(min-width: 640px) 40vw, 90vw"
              className="object-cover"
            />
          ) : null}
        </div>

        {post.images.length > 1 ? (
          <div className="mt-2 flex gap-1.5 overflow-x-auto">
            {post.images.map((entry, index) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => setImageIndex(index)}
                aria-label={`Photo ${index + 1}`}
                aria-current={index === imageIndex}
                className={cn(
                  "relative h-14 w-12 shrink-0 overflow-hidden rounded border-2 transition-colors",
                  index === imageIndex
                    ? "border-neutral-900"
                    : "border-transparent",
                )}
              >
                <Image
                  src={entry.url}
                  alt=""
                  fill
                  sizes="48px"
                  className="object-cover"
                />
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-col">
        {post.caption ? (
          <p className="whitespace-pre-line text-sm leading-relaxed text-neutral-600">
            {post.caption}
          </p>
        ) : null}

        <div className="mt-5 min-w-0 flex-1">
          <h3 className="text-sm font-medium">In this post</h3>
          {post.productTags.length === 0 ? (
            <p className="mt-2 text-sm text-neutral-500">
              Nothing from this post is available to buy right now.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {post.productTags.map((tag) => (
                <li key={tag.productId}>
                  <Link
                    href={`/product/${tag.slug}`}
                    className="flex items-center gap-3 rounded-md border border-neutral-200 p-2 transition-colors hover:border-neutral-400"
                  >
                    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded bg-neutral-100">
                      {tag.imageUrl ? (
                        <Image
                          src={tag.imageUrl}
                          alt=""
                          fill
                          sizes="56px"
                          className="object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{tag.name}</p>
                      {tag.price ? (
                        <p className="text-sm text-neutral-500">
                          {formatMoney(tag.price)}
                        </p>
                      ) : null}
                    </div>
                    <Badge variant="neutral" size="sm">
                      View
                    </Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        {post.permalink ? (
          <a
            href={post.permalink}
            target="_blank"
            rel="noreferrer noopener"
            className="mt-5 text-xs text-neutral-500 underline underline-offset-2 hover:text-neutral-700"
          >
            See the original post on Instagram
          </a>
        ) : null}

        <div className="mt-5 flex items-center gap-2 border-t border-neutral-200 pt-4">
          <Button
            variant="outline"
            size="sm"
            disabled={!hasPrevious}
            onClick={onPrevious}
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!hasNext}
            onClick={onNext}
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}
