"use client";

import type { InstagramPost } from "@marketplace/types";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  InstagramGlyph,
  Separator,
  Skeleton,
  cn,
  formatDate,
  toast,
} from "@marketplace/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Check,
  CircleAlert,
  ExternalLink,
  Info,
  RefreshCw,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PageHeading } from "../../../components/layout/portal-shell";
import { instagramApi } from "../../../lib/api";

/**
 * Instagram import.
 *
 * Nothing here fakes a connection. The connection state is whatever the server
 * reports; if Instagram is not connected, the seller sees the real
 * disconnected state and a Connect button that asks the server to start the
 * OAuth flow.
 *
 * Imported posts become DRAFT products. A post has a caption and photos — it
 * does not carry a price, stock count or sizes, and this flow says so plainly
 * rather than inventing them.
 */
export default function ImportPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const connection = useQuery({
    queryKey: ["instagram-connection"],
    queryFn: () => instagramApi.getConnection(),
    retry: false,
  });

  const connected = connection.data?.status === "CONNECTED";

  const posts = useQuery({
    queryKey: ["instagram-posts"],
    queryFn: () => instagramApi.listImportablePosts(),
    enabled: connected,
    retry: false,
  });

  const connectMutation = useMutation({
    mutationFn: () => instagramApi.beginConnection(),
    onSuccess: ({ authorizationUrl }) => {
      // The server owns the OAuth flow; we only send the seller to it.
      window.location.assign(authorizationUrl);
    },
    onError: (error) =>
      toast.error("Couldn't start the Instagram connection", {
        description:
          error instanceof Error
            ? error.message
            : "The platform's Meta integration is not configured yet.",
      }),
  });

  const importMutation = useMutation({
    mutationFn: (postIds: string[]) => instagramApi.importPosts(postIds),
    onSuccess: ({ createdDraftIds, skipped }) => {
      toast.success(
        `${createdDraftIds.length} ${createdDraftIds.length === 1 ? "draft" : "drafts"} created`,
        {
          description:
            "Set a price, stock and any sizes before publishing them.",
        },
      );
      if (skipped.length > 0) {
        toast.warning(`${skipped.length} skipped`, {
          description: skipped.map((entry) => entry.reason).join(" "),
        });
      }
      setSelected(new Set());
      void queryClient.invalidateQueries({ queryKey: ["seller-products"] });
      router.push("/products?status=DRAFT");
    },
    onError: (error) =>
      toast.error("Import failed", {
        description:
          error instanceof Error
            ? error.message
            : "Nothing was imported. Please try again.",
      }),
  });

  function toggle(postId: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(postId)) next.delete(postId);
      else next.add(postId);
      return next;
    });
  }

  const available = (posts.data ?? []).filter((post) => !post.alreadyImported);

  return (
    <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-10">
      <Button asChild variant="ghost" size="sm" className="-ml-3 mb-5">
        <Link href="/products">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Products
        </Link>
      </Button>

      <PageHeading
        title="Import from Instagram"
        description="Bring your existing posts in as drafts, then fill in the details a post can't tell us."
      />

      {/* Connection state --------------------------------------- */}
      <Card padding="lg" className="mt-8">
        {connection.isPending ? (
          <Skeleton className="h-12 w-full" />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <span
                className={cn(
                  "grid h-10 w-10 shrink-0 place-items-center rounded-md",
                  connected
                    ? "bg-success-soft text-success"
                    : "bg-neutral-100 text-neutral-500",
                )}
              >
                <InstagramGlyph className="h-5 w-5" />
              </span>
              <div>
                <p className="flex items-center gap-2 text-sm font-medium">
                  Instagram
                  <Badge
                    variant={
                      connected
                        ? "success"
                        : connection.data?.status === "ERROR" ||
                            connection.data?.status === "EXPIRED"
                          ? "danger"
                          : "neutral"
                    }
                    size="sm"
                  >
                    {connected
                      ? "Connected"
                      : connection.data?.status === "EXPIRED"
                        ? "Reconnection needed"
                        : connection.data?.status === "ERROR"
                          ? "Error"
                          : "Not connected"}
                  </Badge>
                </p>
                <p className="mt-1 text-xs leading-relaxed text-neutral-500">
                  {connected && connection.data?.username
                    ? `@${connection.data.username}${
                        connection.data.connectedAt
                          ? ` · connected ${formatDate(connection.data.connectedAt)}`
                          : ""
                      }`
                    : (connection.data?.message ??
                      "Connect your account to import your posts.")}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {connected ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => posts.refetch()}
                  loading={posts.isFetching}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Refresh posts
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={() => connectMutation.mutate()}
                  loading={connectMutation.isPending}
                  loadingLabel="Opening Instagram"
                >
                  {connection.data?.status === "EXPIRED" ||
                  connection.data?.status === "ERROR"
                    ? "Reconnect Instagram"
                    : "Connect Instagram"}
                </Button>
              )}
            </div>
          </div>
        )}

        {!connected && !connection.isPending ? (
          <>
            <Separator className="my-5" />
            <div className="flex gap-3 text-xs leading-relaxed text-neutral-600">
              <Info
                className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400"
                aria-hidden="true"
              />
              <div>
                <p className="font-medium text-ink">
                  Why we need your Instagram account
                </p>
                <p className="mt-1">
                  Connecting proves the store belongs to a real business, which
                  is what makes the marketplace worth trusting. We read your
                  account name and your posts so you can import them. We never
                  post for you, and we never see your password — the connection
                  goes through Meta, and the access token stays on our servers.
                </p>
              </div>
            </div>
          </>
        ) : null}

        {connectMutation.isError ? (
          <p
            role="alert"
            className="mt-5 flex gap-2 rounded-md bg-danger-soft p-3 text-xs leading-relaxed text-danger"
          >
            <CircleAlert
              className="mt-0.5 h-3.5 w-3.5 shrink-0"
              aria-hidden="true"
            />
            We couldn&rsquo;t start the connection. The platform&rsquo;s Meta
            integration isn&rsquo;t configured yet, so importing is unavailable.
            Nothing is wrong with your account.
          </p>
        ) : null}
      </Card>

      {/* Post picker --------------------------------------------- */}
      {connected ? (
        <section className="mt-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-medium">Your posts</h2>
            <AnimatePresence initial={false}>
              {selected.size > 0 ? (
                <motion.p
                  key="count"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }}
                  className="text-xs text-neutral-500 tabular-nums"
                  aria-live="polite"
                >
                  {selected.size} selected
                </motion.p>
              ) : null}
            </AnimatePresence>
          </div>

          {posts.isPending ? (
            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 8 }, (_, index) => (
                <Skeleton key={index} className="aspect-square" />
              ))}
            </div>
          ) : posts.isError ? (
            <EmptyState
              className="mt-5"
              icon={<CircleAlert className="h-6 w-6" aria-hidden="true" />}
              title="We couldn't load your posts"
              description="Instagram didn't return your media. Try refreshing in a moment."
              action={
                <Button
                  onClick={() => posts.refetch()}
                  loading={posts.isFetching}
                >
                  Try again
                </Button>
              }
            />
          ) : available.length === 0 ? (
            <EmptyState
              className="mt-5"
              icon={<InstagramGlyph className="h-6 w-6" />}
              title="Nothing left to import"
              description="Every post we can see has already been brought in. New posts will appear here."
              action={
                <Button asChild variant="outline">
                  <Link href="/products">Back to products</Link>
                </Button>
              }
            />
          ) : (
            <ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {available.map((post) => (
                <li key={post.id}>
                  <PostTile
                    post={post}
                    selected={selected.has(post.id)}
                    onToggle={() => toggle(post.id)}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {/* Sticky import bar ---------------------------------------- */}
      <AnimatePresence>
        {selected.size > 0 ? (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200 bg-canvas/95 px-5 py-4 backdrop-blur-xl"
          >
            <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
              <p className="text-sm">
                <span className="font-medium tabular-nums">
                  {selected.size}
                </span>{" "}
                {selected.size === 1 ? "post" : "posts"} will be imported as{" "}
                {selected.size === 1 ? "a draft" : "drafts"}.
                <span className="ml-1 text-neutral-500">
                  You&rsquo;ll set prices and stock next.
                </span>
              </p>
              <div className="flex items-center gap-2">
                <Button variant="ghost" onClick={() => setSelected(new Set())}>
                  Clear
                </Button>
                <Button
                  onClick={() => importMutation.mutate(Array.from(selected))}
                  loading={importMutation.isPending}
                  loadingLabel="Importing"
                >
                  Import as drafts
                </Button>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function PostTile({
  post,
  selected,
  onToggle,
}: {
  post: InstagramPost;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="group">
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={selected}
        className={cn(
          "relative block w-full overflow-hidden rounded-lg border-2 bg-neutral-100",
          "transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
          selected
            ? "border-ink shadow-raised"
            : "border-transparent hover:border-neutral-300",
        )}
      >
        <span className="relative block aspect-square">
          {post.mediaUrls[0] ? (
            <Image
              src={post.mediaUrls[0]}
              alt=""
              fill
              sizes="(max-width: 640px) 50vw, 25vw"
              className={cn(
                "object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
                "motion-safe:group-hover:scale-105",
              )}
            />
          ) : null}
        </span>

        {post.mediaUrls.length > 1 ? (
          <span className="absolute right-2 top-2 rounded-sm bg-ink/70 px-1.5 py-0.5 text-[0.625rem] font-medium tabular-nums text-canvas backdrop-blur-sm">
            {post.mediaUrls.length}
          </span>
        ) : null}

        {/* Animated selection tick */}
        <span
          className={cn(
            "absolute left-2 top-2 grid h-6 w-6 place-items-center rounded-full border-2 transition-colors duration-150",
            selected
              ? "border-ink bg-ink text-canvas"
              : "border-surface bg-surface/70 backdrop-blur-sm",
          )}
          aria-hidden="true"
        >
          <AnimatePresence initial={false}>
            {selected ? (
              <motion.span
                initial={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.4, opacity: 0 }}
                transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
              >
                <Check className="h-3.5 w-3.5" strokeWidth={3} />
              </motion.span>
            ) : null}
          </AnimatePresence>
        </span>
      </button>

      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-neutral-600">
        {post.caption}
      </p>
      <p className="mt-1 flex items-center gap-2 text-[0.6875rem] text-neutral-400">
        <span>{formatDate(post.postedAt)}</span>
        <a
          href={post.permalink}
          target="_blank"
          rel="noreferrer noopener"
          onClick={(event) => event.stopPropagation()}
          className="inline-flex items-center gap-1 underline-offset-2 hover:text-ink hover:underline"
        >
          View post
          <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
        </a>
      </p>
    </div>
  );
}
