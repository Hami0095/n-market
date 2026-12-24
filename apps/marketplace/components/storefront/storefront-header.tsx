"use client";

import type { CreatorProfile } from "@marketplace/types";
import { Button, InstagramGlyph, cn, toast } from "@marketplace/ui";
import { AnimatePresence, motion } from "framer-motion";
import { BadgeCheck, Check, Copy, Heart, MapPin } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { pluralize } from "../../lib/format";
import type { StorefrontDetails } from "../../lib/api/stores";
import { useWishlist } from "../../lib/state/wishlist";
import { FollowButton } from "../commerce/follow-button";
import { StoreHeading } from "./storefront-shell";
import { displayedBranding } from "../../lib/store-presentation";

/**
 * The creator's masthead.
 *
 * One seller, one page: this is both the shop's cover and the creator's
 * identity, so it carries the verified mark and the three counts alongside the
 * brand. The handle is plain text rather than a link, because the page it used
 * to point at is this one.
 *
 * The cover crossfades when it changes, which matters in the seller's live
 * preview — swapping a cover image should feel like a dissolve, not a flash.
 */
export function StorefrontHeader({
  store,
  creator,
}: {
  store: StorefrontDetails;
  /** Read server-side, so the counts are right on first paint. */
  creator: CreatorProfile;
}) {
  const { hasStore, toggleStore, ready } = useWishlist();
  const [copied, setCopied] = useState(false);
  const saved = ready && hasStore(store.username);

  // A seller without a banner gets no band at all, rather than an empty
  // coloured strip pretending one is loading. It also decides whether the
  // avatar is pulled up over anything: with no cover there is nothing to
  // overlap, so it sits in the flow.
  const cover = store.coverImageUrl;
  // The avatar and bio may be the seller's own or, at their choice, the ones
  // from their Instagram profile. Their own are never overwritten.
  const branding = displayedBranding(store);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/creator/${store.username}`,
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy the link", {
        description: "Your browser blocked clipboard access.",
      });
    }
  }

  return (
    <header>
      {/* Cover ---------------------------------------------------- */}
      {cover ? (
        <div
          className="relative w-full overflow-hidden bg-[var(--store-surface)]"
          style={{ aspectRatio: "var(--store-cover-aspect)" }}
        >
          <AnimatePresence initial={false} mode="popLayout">
            <motion.div
              key={cover}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
              className="absolute inset-0"
            >
              <Image
                src={cover}
                alt=""
                fill
                priority
                sizes="100vw"
                className="object-cover"
              />
            </motion.div>
          </AnimatePresence>
        </div>
      ) : null}

      {/* Identity ------------------------------------------------- */}
      <div className="page-shell">
        {/* Only the avatar rides up over the banner. The name used to come
            with it, which put heading text on top of a photograph nobody
            chose for legibility — on a busy cover the brand became
            unreadable. The text now starts below the banner's edge. */}
        <div
          className={cn(
            "flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between",
            cover ? "pt-4" : "pt-8",
          )}
        >
          <div className="flex items-end gap-4">
            <div
              className={cn(
                "relative h-24 w-24 shrink-0 overflow-hidden border-4 sm:h-28 sm:w-28",
                cover && "-mt-16 sm:-mt-20",
                "border-[var(--store-bg)] bg-[var(--store-surface)]",
                "rounded-[var(--store-radius)]",
                "motion-safe:transition-[border-radius,border-color] motion-safe:duration-400",
              )}
            >
              <AnimatePresence initial={false} mode="popLayout">
                {branding.avatarUrl ? (
                  <motion.div
                    key={branding.avatarUrl}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.3 }}
                    className="absolute inset-0"
                  >
                    <Image
                      src={branding.avatarUrl}
                      alt=""
                      fill
                      sizes="112px"
                      className="object-cover"
                    />
                  </motion.div>
                ) : (
                  <span className="grid h-full place-items-center text-xl font-medium">
                    {store.name.slice(0, 2).toUpperCase()}
                  </span>
                )}
              </AnimatePresence>
            </div>

            <div className="pb-1">
              <StoreHeading as="h1">
                <span className="inline-flex items-center gap-1.5">
                  {store.name}
                  {creator.verified ? (
                    <BadgeCheck
                      className="h-[0.7em] w-[0.7em] text-success"
                      aria-label="Verified seller"
                    />
                  ) : null}
                </span>
              </StoreHeading>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--store-muted)]">
                <span>@{store.username}</span>
                {store.city ? (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {store.city}
                  </span>
                ) : null}
                <span className="tabular-nums">
                  {pluralize(creator.postCount, "post")}
                </span>
                <span className="tabular-nums">
                  {pluralize(creator.followerCount, "follower")}
                </span>
                <span className="tabular-nums">
                  {pluralize(store.productCount, "product")}
                </span>
              </p>

              <FollowButton username={store.username} className="mt-3" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pb-1">
            {store.instagramUsername ? (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="border-[var(--store-border)] bg-transparent text-[var(--store-fg)] hover:bg-[var(--store-surface)]"
              >
                <a
                  href={`https://instagram.com/${store.instagramUsername}`}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  <InstagramGlyph className="h-4 w-4" />
                  {store.instagramUsername}
                </a>
              </Button>
            ) : null}

            <Button
              variant="outline"
              size="sm"
              aria-pressed={saved}
              onClick={() => {
                const added = toggleStore(store.username);
                toast.success(added ? "Store saved" : "Store removed", {
                  description: store.name,
                });
              }}
              className="border-[var(--store-border)] bg-transparent text-[var(--store-fg)] hover:bg-[var(--store-surface)]"
            >
              <Heart
                className={cn("h-4 w-4", saved && "fill-current")}
                aria-hidden="true"
              />
              {saved ? "Saved" : "Save store"}
            </Button>

            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Copy storefront link"
              onClick={copyLink}
              className="border-[var(--store-border)] bg-transparent text-[var(--store-fg)] hover:bg-[var(--store-surface)]"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </Button>
          </div>
        </div>

        {branding.bio ? (
          <div className="mt-6 max-w-2xl">
            <p className="text-sm leading-relaxed text-[var(--store-muted)] text-pretty sm:text-base">
              {branding.bio}
            </p>
            {/* Said plainly when the words are Instagram's rather than the
                seller's own writing for this shop. */}
            {branding.bioFromInstagram && branding.instagramUsername ? (
              <p
                className="mt-1.5 text-xs"
                style={{ color: "var(--store-muted)" }}
              >
                From @{branding.instagramUsername} on Instagram
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </header>
  );
}
