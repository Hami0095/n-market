"use client";

import { Button, cn, toast } from "@marketplace/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { authApi, followsApi } from "../../lib/api";
import { pluralize } from "../../lib/format";

/**
 * Follow a store.
 *
 * Distinct from "Save store" beside it, and the difference is real: saving is
 * a bookmark held in this browser, following is an account-level relationship
 * the seller can see the size of.
 *
 * The count comes from the server both before and after the write, so the
 * number shown is always one the server would report — no local increment that
 * could survive a failed request.
 */
export function FollowButton({
  username,
  storeName,
  /** Rendered server-side, so the count is right on first paint. */
  initialFollowerCount,
  className,
}: {
  username: string;
  storeName: string;
  initialFollowerCount: number;
  className?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const viewer = useQuery({
    queryKey: ["current-user"],
    queryFn: () => authApi.getCurrentUser(),
    retry: false,
    staleTime: 60_000,
  });
  const signedIn = Boolean(viewer.data);

  // Only signed-in visitors have a relationship to read. A signed-out one sees
  // the public count and a button that sends them to sign in.
  const state = useQuery({
    queryKey: ["store-follow", username],
    queryFn: () => followsApi.getFollowState(username),
    enabled: signedIn,
    retry: false,
  });

  const toggle = useMutation({
    mutationFn: (next: boolean) =>
      next ? followsApi.follow(username) : followsApi.unfollow(username),
    onSuccess: (result, next) => {
      queryClient.setQueryData(["store-follow", username], result);
      void queryClient.invalidateQueries({ queryKey: ["following"] });
      toast.success(next ? `Following ${storeName}` : "Unfollowed", {
        description: next
          ? "Their new posts will show in the stores you follow."
          : storeName,
      });
    },
    onError: (error) =>
      toast.error("Couldn't change that", {
        description:
          error instanceof Error ? error.message : "Nothing was changed.",
      }),
  });

  const following = state.data?.following ?? false;
  // Before the state query resolves, the server-rendered count is still the
  // truthful one to show.
  const followerCount = state.data?.followerCount ?? initialFollowerCount;

  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <Button
        size="sm"
        variant={following ? "outline" : "primary"}
        aria-pressed={signedIn ? following : undefined}
        loading={toggle.isPending}
        onClick={() => {
          if (!signedIn) {
            router.push(
              `/login?next=${encodeURIComponent(`/creator/${username}`)}`,
            );
            return;
          }
          toggle.mutate(!following);
        }}
        className={cn(
          following &&
            "border-[var(--store-border)] bg-transparent text-[var(--store-fg)] hover:bg-[var(--store-surface)]",
        )}
      >
        {following ? (
          <Check className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Plus className="h-4 w-4" aria-hidden="true" />
        )}
        {following ? "Following" : "Follow"}
      </Button>

      <span className="text-sm tabular-nums text-[var(--store-muted)]">
        {pluralize(followerCount, "follower")}
      </span>
    </div>
  );
}
