"use client";

import {
  Badge,
  Button,
  EmptyState,
  Skeleton,
  formatRelative,
  toast,
} from "@marketplace/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Images, UserPlus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { followsApi } from "../../../lib/api";

/**
 * Stores the customer follows.
 *
 * Distinct from saved stores on the wishlist page, and the page says so: saving
 * is a bookmark on this device, following is a relationship on the account that
 * the seller can see the size of.
 *
 * Each row says how many of that seller's posts are on their storefront right
 * now, because that is the reason to come back.
 */
export default function FollowingPage() {
  const queryClient = useQueryClient();

  const following = useQuery({
    queryKey: ["following"],
    queryFn: () => followsApi.listFollowing(),
    retry: false,
  });

  const unfollow = useMutation({
    mutationFn: (username: string) => followsApi.unfollow(username),
    onSuccess: (_result, username) => {
      toast.success("Unfollowed");
      void queryClient.invalidateQueries({ queryKey: ["following"] });
      void queryClient.invalidateQueries({
        queryKey: ["store-follow", username],
      });
    },
    onError: (error) =>
      toast.error("Couldn't unfollow", {
        description:
          error instanceof Error ? error.message : "Nothing was changed.",
      }),
  });

  const stores = following.data ?? [];

  return (
    <div>
      <h1 className="text-title font-medium tracking-tight">Following</h1>
      <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-neutral-500">
        Sellers you follow. This is kept on your account — separate from the
        stores you have saved on this device.
      </p>

      <div className="mt-8">
        {following.isPending ? (
          <ul className="space-y-3">
            {Array.from({ length: 3 }, (_, index) => (
              <li key={index}>
                <Skeleton className="h-20 w-full" />
              </li>
            ))}
          </ul>
        ) : stores.length === 0 ? (
          <EmptyState
            icon={<UserPlus className="h-5 w-5" />}
            title="You aren't following anyone yet"
            description="Follow a seller from their storefront and they will show up here."
            action={
              <Button asChild>
                <Link href="/stores">Browse sellers</Link>
              </Button>
            }
          />
        ) : (
          <ul className="space-y-3">
            {stores.map((store) => (
              <li
                key={store.id}
                className="flex flex-wrap items-center gap-4 rounded-lg border border-neutral-200 bg-surface p-4"
              >
                <Link
                  href={`/creator/${store.username}`}
                  className="relative h-14 w-14 shrink-0 overflow-hidden rounded-md bg-neutral-100"
                >
                  {store.logoUrl ? (
                    <Image
                      src={store.logoUrl}
                      alt=""
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  ) : (
                    <span className="grid h-full place-items-center text-sm font-medium">
                      {store.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </Link>

                <div className="min-w-0 flex-1">
                  <Link
                    href={`/creator/${store.username}`}
                    className="text-sm font-medium hover:underline"
                  >
                    {store.name}
                  </Link>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    @{store.username} · followed{" "}
                    {formatRelative(store.followedAt)}
                  </p>
                  {store.bio ? (
                    <p className="mt-1.5 line-clamp-1 text-xs text-neutral-500">
                      {store.bio}
                    </p>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  {store.visibleContentCount > 0 ? (
                    <Badge variant="neutral" size="sm">
                      <Images className="h-3 w-3" aria-hidden="true" />
                      {store.visibleContentCount}
                    </Badge>
                  ) : null}
                  <Button
                    variant="outline"
                    size="sm"
                    loading={
                      unfollow.isPending &&
                      unfollow.variables === store.username
                    }
                    onClick={() => unfollow.mutate(store.username)}
                  >
                    Unfollow
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
