"use client";

import type { FeedContentPost } from "@marketplace/types";
import {
  Badge,
  Button,
  EmptyState,
  Skeleton,
  cn,
  formatDate,
} from "@marketplace/ui";
import { useQuery } from "@tanstack/react-query";
import { Images, ShoppingBag } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { contentApi } from "../../lib/api";

/**
 * Posts from across the marketplace.
 *
 * Creators the buyer follows come first. The feed says so out loud rather than
 * reordering quietly — a buyer should be able to tell why something is near
 * the top, and a "Following" mark on the tile is how.
 *
 * Rendered on the client on purpose: the order depends on who is looking, and
 * a server-rendered version would either be cached for the wrong person or
 * force every page that embeds it to be uncacheable.
 */
export function ContentFeed({
  limit = 24,
  className,
}: {
  limit?: number;
  className?: string;
}) {
  const feed = useQuery({
    queryKey: ["content-feed", limit],
    queryFn: () => contentApi.getFeed(limit),
    retry: false,
  });

  if (feed.isPending) {
    return (
      <ul
        className={cn(
          "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4",
          className,
        )}
      >
        {Array.from({ length: 8 }, (_, index) => (
          <li key={index}>
            <Skeleton className="aspect-4/5 w-full" />
          </li>
        ))}
      </ul>
    );
  }

  // A failure here is a failure, not an empty marketplace.
  if (feed.isError) {
    return (
      <EmptyState
        icon={<Images className="h-5 w-5" />}
        title="We couldn't load the feed"
        description="This is a connection problem, not an empty marketplace."
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => feed.refetch()}
            loading={feed.isFetching}
          >
            Try again
          </Button>
        }
        variant="inline"
      />
    );
  }

  const posts = feed.data?.posts ?? [];
  if (posts.length === 0) {
    return (
      <EmptyState
        icon={<Images className="h-5 w-5" />}
        title="Nothing here yet"
        description="Sellers haven't put any posts on their profiles yet."
        action={
          <Button asChild variant="outline" size="sm">
            <Link href="/stores">Browse sellers</Link>
          </Button>
        }
        variant="inline"
      />
    );
  }

  return (
    <div className={className}>
      {feed.data?.personalised ? (
        <p className="mb-4 text-xs text-neutral-500">
          Showing {feed.data.fromFollowed} from creators you follow first.
        </p>
      ) : null}

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {posts.map((post) => (
          <li key={post.id}>
            <FeedTile post={post} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function FeedTile({ post }: { post: FeedContentPost }) {
  const cover = post.images[0];
  const shoppable = post.productTags.length > 0;

  return (
    <article className="group">
      <Link
        href={`/creator/${post.creator.username}/posts/${post.id}`}
        className="relative block aspect-4/5 w-full overflow-hidden rounded-lg bg-neutral-100"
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

        {post.followed ? (
          <Badge variant="neutral" size="sm" className="absolute left-2 top-2">
            Following
          </Badge>
        ) : null}

        {post.images.length > 1 ? (
          <span className="absolute right-2 top-2 rounded bg-black/55 px-1.5 py-0.5 text-2xs font-medium text-white">
            {post.images.length}
          </span>
        ) : null}

        {shoppable ? (
          <span className="absolute inset-x-2 bottom-2 flex items-center justify-center gap-1.5 rounded-md bg-white/92 py-1.5 text-xs font-medium text-neutral-900 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
            Shop {post.productTags.length}
          </span>
        ) : null}
      </Link>

      <div className="mt-2 flex items-center gap-2">
        <Link
          href={`/creator/${post.creator.username}`}
          className="relative h-6 w-6 shrink-0 overflow-hidden rounded-full bg-neutral-100"
        >
          {post.creator.logoUrl ? (
            <Image
              src={post.creator.logoUrl}
              alt=""
              fill
              sizes="24px"
              className="object-cover"
            />
          ) : null}
        </Link>
        <Link
          href={`/creator/${post.creator.username}`}
          className="min-w-0 flex-1 truncate text-xs font-medium hover:underline"
        >
          {post.creator.name}
        </Link>
        <span className="shrink-0 text-2xs text-neutral-400">
          {formatDate(post.postedAt)}
        </span>
      </div>
    </article>
  );
}
