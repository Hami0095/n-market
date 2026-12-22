import type { CreatorProfile } from "@marketplace/types";
import { Button, InstagramGlyph } from "@marketplace/ui";
import { BadgeCheck } from "lucide-react";
import { FollowButton } from "../storefront/follow-button";

/**
 * The creator's identity, in the seller's own theme.
 *
 * Used on the themed path, where `StoreHeader` has already shown the logo and
 * the name — so this deliberately repeats neither. What it adds is the part a
 * shop header has no place for: whether the seller is verified, what they have
 * actually published, and the follow action.
 *
 * The three counts are posts, followers and products. All three are counted
 * rows. There is no view count or engagement figure, because nothing in this
 * platform records either.
 */
export function CreatorIdentity({ creator }: { creator: CreatorProfile }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <p
          className="flex items-center gap-1.5 text-sm font-medium"
          style={{ color: "var(--store-fg)" }}
        >
          @{creator.username}
          {creator.verified ? (
            <BadgeCheck
              className="h-4 w-4 text-success"
              aria-label="Verified seller"
            />
          ) : null}
        </p>

        <dl
          className="flex items-center gap-5 text-sm"
          style={{ color: "var(--store-muted)" }}
        >
          <Count label="post" value={creator.postCount} />
          <Count label="follower" value={creator.followerCount} />
          <Count label="product" value={creator.productCount} />
        </dl>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <FollowButton
          username={creator.username}
          storeName={creator.name}
          initialFollowerCount={creator.followerCount}
        />

        {creator.instagramUsername ? (
          <Button
            asChild
            variant="outline"
            size="sm"
            className="border-[var(--store-border)] bg-transparent text-[var(--store-fg)] hover:bg-[var(--store-surface)]"
          >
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
    </div>
  );
}

function Count({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dt className="sr-only">{label}</dt>
      <dd
        className="font-medium tabular-nums"
        style={{ color: "var(--store-fg)" }}
      >
        {value}
      </dd>
      <p className="text-xs">{value === 1 ? label : `${label}s`}</p>
    </div>
  );
}
