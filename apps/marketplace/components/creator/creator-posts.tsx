import type { PublicContentPost } from "@marketplace/types";
import { EmptyState } from "@marketplace/ui";
import { Images, ShoppingBag } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

/**
 * The creator's posts.
 *
 * Each tile is a link to the post's own page, not a dialog. That is the point:
 * a post here has a URL a seller can send to a customer, and a page a search
 * engine can read. A lightbox would have had neither.
 *
 * Tile backgrounds read the seller's theme where one is set, so a dark theme
 * does not show pale squares while its images load.
 */
export function CreatorPosts({
  posts,
  username,
  creatorName,
}: {
  posts: PublicContentPost[];
  username: string;
  creatorName: string;
}) {
  if (posts.length === 0) {
    return (
      <EmptyState
        icon={<Images className="h-5 w-5" />}
        title="No posts yet"
        description={`${creatorName} hasn't put anything on their profile yet.`}
        variant="inline"
      />
    );
  }

  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
      {posts.map((post) => {
        const cover = post.images[0];
        const shoppable = post.productTags.length > 0;
        return (
          <li key={post.id}>
            <Link
              href={`/creator/${username}/posts/${post.id}`}
              className="group relative block aspect-square w-full overflow-hidden rounded-lg bg-[var(--store-surface,theme(colors.neutral.100))]"
            >
              {cover ? (
                <Image
                  src={cover.url}
                  alt={post.headline ?? post.caption?.slice(0, 120) ?? ""}
                  fill
                  sizes="(min-width: 640px) 30vw, 48vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              ) : null}

              {post.images.length > 1 ? (
                <span className="absolute right-2 top-2 rounded bg-black/55 px-1.5 py-0.5 text-2xs font-medium text-white">
                  {post.images.length}
                </span>
              ) : null}

              {/* Only claimed where it is true: a tile with nothing tagged
                  does not offer to be shopped. */}
              {shoppable ? (
                <span className="absolute inset-x-2 bottom-2 flex items-center justify-center gap-1.5 rounded-md bg-white/92 py-1.5 text-xs font-medium text-neutral-900 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                  <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                  Shop {post.productTags.length}
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
