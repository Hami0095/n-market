import type { CreatorProfile } from "@marketplace/types";
import { Button, InstagramGlyph } from "@marketplace/ui";
import { BadgeCheck, Store } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { FollowButton } from "../storefront/follow-button";
import { pluralize } from "../../lib/format";

/**
 * The creator's identity.
 *
 * Deliberately plain: an avatar, a name, a handle, a bio, three counts and a
 * follow action. No cover image, because the schema does not hold one, and a
 * decorative placeholder band would be chrome pretending to be the seller's
 * own art direction.
 *
 * The three counts are posts, followers and products — all counted from rows
 * that exist. There is no view count or engagement figure, because nothing in
 * this platform records either.
 */
export function CreatorHeader({ creator }: { creator: CreatorProfile }) {
  return (
    <header className="flex flex-col items-center text-center">
      <div className="relative h-24 w-24 overflow-hidden rounded-full bg-neutral-100 sm:h-28 sm:w-28">
        {creator.logoUrl ? (
          <Image
            src={creator.logoUrl}
            alt=""
            fill
            priority
            sizes="112px"
            className="object-cover"
          />
        ) : (
          <span className="grid h-full place-items-center text-xl font-medium">
            {creator.name.slice(0, 2).toUpperCase()}
          </span>
        )}
      </div>

      <h1 className="mt-4 flex items-center gap-1.5 text-title font-medium tracking-tight">
        {creator.name}
        {creator.verified ? (
          <BadgeCheck
            className="h-4.5 w-4.5 text-success"
            aria-label="Verified seller"
          />
        ) : null}
      </h1>
      <p className="mt-1 text-sm text-neutral-500">@{creator.username}</p>

      {/* Counts ---------------------------------------------------- */}
      <dl className="mt-5 flex items-center gap-6 text-sm">
        <div>
          <dt className="sr-only">Posts</dt>
          <dd className="font-medium tabular-nums">{creator.postCount}</dd>
          <p className="text-xs text-neutral-500">
            {creator.postCount === 1 ? "post" : "posts"}
          </p>
        </div>
        <div>
          <dt className="sr-only">Followers</dt>
          <dd className="font-medium tabular-nums">{creator.followerCount}</dd>
          <p className="text-xs text-neutral-500">
            {creator.followerCount === 1 ? "follower" : "followers"}
          </p>
        </div>
        <div>
          <dt className="sr-only">Products</dt>
          <dd className="font-medium tabular-nums">{creator.productCount}</dd>
          <p className="text-xs text-neutral-500">
            {creator.productCount === 1 ? "product" : "products"}
          </p>
        </div>
      </dl>

      {creator.bio ? (
        <p className="mt-5 max-w-xl text-sm leading-relaxed text-neutral-600 text-pretty">
          {creator.bio}
        </p>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <FollowButton
          username={creator.username}
          storeName={creator.name}
          initialFollowerCount={creator.followerCount}
        />

        {/* The shop is a different page with a different job, so it is a link
            rather than a tab: this profile is identity and content. */}
        <Button asChild variant="outline" size="sm">
          <Link href={`/store/${creator.username}`}>
            <Store className="h-4 w-4" aria-hidden="true" />
            Visit the shop
          </Link>
        </Button>

        {creator.instagramUsername ? (
          <Button asChild variant="ghost" size="sm">
            <a
              href={`https://instagram.com/${creator.instagramUsername}`}
              target="_blank"
              rel="noreferrer noopener"
            >
              <InstagramGlyph className="h-4 w-4" />
              {creator.instagramUsername}
            </a>
          </Button>
        ) : null}
      </div>
    </header>
  );
}

/** A row of other creators. Plainly labelled, because nothing here is ranked. */
export function CreatorRail({
  creators,
  title,
}: {
  creators: Array<{
    id: string;
    name: string;
    username: string;
    logoUrl: string | null;
    postCount: number;
  }>;
  title: string;
}) {
  if (creators.length === 0) return null;

  return (
    <section aria-labelledby="creator-rail-heading">
      <h2 id="creator-rail-heading" className="text-sm font-medium">
        {title}
      </h2>
      <ul className="mt-4 flex gap-5 overflow-x-auto pb-2">
        {creators.map((creator) => (
          <li key={creator.id} className="shrink-0">
            <Link
              href={`/creator/${creator.username}`}
              className="flex w-24 flex-col items-center text-center"
            >
              <span className="relative h-16 w-16 overflow-hidden rounded-full bg-neutral-100">
                {creator.logoUrl ? (
                  <Image
                    src={creator.logoUrl}
                    alt=""
                    fill
                    sizes="64px"
                    className="object-cover"
                  />
                ) : (
                  <span className="grid h-full place-items-center text-sm font-medium">
                    {creator.name.slice(0, 2).toUpperCase()}
                  </span>
                )}
              </span>
              <span className="mt-2 line-clamp-1 text-xs font-medium">
                {creator.name}
              </span>
              <span className="text-2xs text-neutral-500">
                {pluralize(creator.postCount, "post")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
