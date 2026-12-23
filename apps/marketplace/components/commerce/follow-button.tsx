"use client";

import { Button, cn } from "@marketplace/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UserPlus, UserCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  followStore,
  getFollowStatus,
  unfollowStore,
} from "../../lib/api/stores";

type Props = {
  username: string;
  /** "icon" = compact icon-only chip for product cards, "default" = full button for store pages */
  variant?: "icon" | "default";
  className?: string;
};

export function FollowButton({
  username,
  variant = "default",
  className,
}: Props) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const key = ["follow", username];

  const { data, isLoading } = useQuery({
    queryKey: key,
    queryFn: () => getFollowStatus(username),
    retry: false,
    staleTime: 60_000,
  });

  const mutation = useMutation({
    mutationFn: () =>
      data?.following ? unfollowStore(username) : followStore(username),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<typeof data>(key);
      queryClient.setQueryData(key, (old: typeof data) =>
        old
          ? {
              following: !old.following,
              followerCount: old.followerCount + (old.following ? -1 : 1),
            }
          : old,
      );
      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      queryClient.setQueryData(key, ctx?.previous);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: key });
      queryClient.invalidateQueries({ queryKey: ["following"] });
    },
  });

  function handleClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    // Not logged in — no data means auth failed; redirect to login.
    if (!data) {
      router.push("/login");
      return;
    }
    mutation.mutate();
  }

  if (isLoading) return null;

  if (variant === "icon") {
    return (
      <button
        onClick={handleClick}
        disabled={mutation.isPending}
        aria-label={data?.following ? "Unfollow store" : "Follow store"}
        className={cn(
          "flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors",
          data?.following
            ? "bg-ink text-canvas hover:bg-ink/80"
            : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200",
          "disabled:opacity-50",
          className,
        )}
      >
        {data?.following ? (
          <UserCheck className="h-2.5 w-2.5" aria-hidden="true" />
        ) : (
          <UserPlus className="h-2.5 w-2.5" aria-hidden="true" />
        )}
        {data?.following ? "Following" : "Follow"}
      </button>
    );
  }

  return (
    <Button
      variant={data?.following ? "outline" : "solid"}
      size="sm"
      onClick={handleClick}
      disabled={mutation.isPending}
      className={className}
    >
      {data?.following ? (
        <UserCheck className="h-4 w-4" aria-hidden="true" />
      ) : (
        <UserPlus className="h-4 w-4" aria-hidden="true" />
      )}
      {data?.following ? "Following" : "Follow"}
    </Button>
  );
}
