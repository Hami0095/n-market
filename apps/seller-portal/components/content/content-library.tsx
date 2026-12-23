"use client";

import type { StoreContentPost, StoreContentStatus } from "@marketplace/types";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  InstagramGlyph,
  Separator,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
  cn,
  formatDate,
  formatRelative,
  toast,
} from "@marketplace/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CircleAlert,
  Eye,
  EyeOff,
  Images,
  Pencil,
  RefreshCw,
  Tag,
  Trash2,
} from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { PageHeading } from "../layout/portal-shell";
import { contentApi, instagramApi } from "../../lib/api";
import { ContentPostEditor } from "./content-post-editor";
import { InstagramProfileCard } from "./instagram-profile-card";

const TABS: Array<{ value: StoreContentStatus | "ALL"; label: string }> = [
  { value: "ALL", label: "All" },
  { value: "PENDING", label: "Not on profile" },
  { value: "VISIBLE", label: "On profile" },
  { value: "HIDDEN", label: "Hidden" },
];

/**
 * The content library.
 *
 * The screen a seller who already sells on Instagram should land on: their own
 * posts, already here, waiting to be put on their profile and tagged — not an
 * empty page asking them to upload everything a second time.
 *
 * Nothing on this screen pretends. A post is on the profile only when the
 * seller has said so, and the connection badge reports whatever the server
 * says, including "not configured".
 */
export function ContentLibrary() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<StoreContentStatus | "ALL">("ALL");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<StoreContentPost | null>(null);

  const library = useQuery({
    queryKey: ["content-library"],
    queryFn: () => contentApi.getLibrary(),
    retry: false,
  });

  const connection = useQuery({
    queryKey: ["instagram-connection"],
    queryFn: () => instagramApi.getConnection(),
    retry: false,
  });

  const connected = connection.data?.status === "CONNECTED";

  const syncMutation = useMutation({
    mutationFn: () => instagramApi.sync(),
    onSuccess: (result) => {
      toast.success(
        result.created > 0
          ? `${result.created} new ${result.created === 1 ? "post" : "posts"} brought in`
          : "Your library is up to date",
        {
          description:
            result.created > 0
              ? "They are not on your profile yet — choose what to show."
              : `Checked ${result.fetched} ${result.fetched === 1 ? "post" : "posts"} on Instagram.`,
        },
      );
      if (result.skipped.length > 0) {
        toast.warning(
          `${result.skipped.length} ${result.skipped.length === 1 ? "post" : "posts"} skipped`,
          { description: result.skipped[0]?.reason },
        );
      }
      void queryClient.invalidateQueries({ queryKey: ["content-library"] });
      void queryClient.invalidateQueries({
        queryKey: ["instagram-connection"],
      });
    },
    onError: (error) =>
      toast.error("Couldn't bring your posts in", {
        description:
          error instanceof Error
            ? error.message
            : "Nothing was changed. Please try again.",
      }),
  });

  const connectMutation = useMutation({
    mutationFn: () => instagramApi.beginConnection(),
    onSuccess: ({ authorizationUrl }) => {
      // The server owns the OAuth flow; the browser only follows it.
      window.location.assign(authorizationUrl);
    },
    onError: (error) =>
      toast.error("Couldn't start the Instagram connection", {
        description:
          error instanceof Error
            ? error.message
            : "Instagram is not configured on this server yet.",
      }),
  });

  const visibilityMutation = useMutation({
    mutationFn: ({
      postIds,
      status,
    }: {
      postIds: string[];
      status: StoreContentStatus;
    }) => contentApi.setVisibility(postIds, status),
    onSuccess: (result, variables) => {
      toast.success(
        variables.status === "VISIBLE"
          ? `${result.updated} on your profile`
          : `${result.updated} taken off your profile`,
      );
      setSelected(new Set());
      void queryClient.invalidateQueries({ queryKey: ["content-library"] });
    },
    onError: (error) =>
      toast.error("Couldn't change what is shown", {
        description:
          error instanceof Error ? error.message : "Nothing was changed.",
      }),
  });

  const draftMutation = useMutation({
    mutationFn: (postIds: string[]) => contentApi.createDrafts(postIds),
    onSuccess: ({ createdDraftIds, skipped }) => {
      toast.success(
        `${createdDraftIds.length} ${createdDraftIds.length === 1 ? "draft" : "drafts"} created`,
        {
          description:
            "Add a price, stock and any sizes before publishing them.",
        },
      );
      if (skipped.length > 0) {
        toast.warning(`${skipped.length} skipped`, {
          description: skipped[0]?.reason,
        });
      }
      setSelected(new Set());
      void queryClient.invalidateQueries({ queryKey: ["seller-products"] });
      void queryClient.invalidateQueries({ queryKey: ["content-library"] });
    },
    onError: (error) =>
      toast.error("Couldn't create drafts", {
        description:
          error instanceof Error ? error.message : "Nothing was created.",
      }),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => contentApi.removePost(id),
    onSuccess: () => {
      toast.success("Post removed from your library");
      void queryClient.invalidateQueries({ queryKey: ["content-library"] });
    },
    onError: (error) =>
      toast.error("Couldn't remove that post", {
        description:
          error instanceof Error ? error.message : "Nothing was changed.",
      }),
  });

  const posts = library.data?.posts ?? [];
  const shown = tab === "ALL" ? posts : posts.filter((p) => p.status === tab);
  const counts = library.data?.counts;

  function toggle(postId: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(postId)) next.delete(postId);
      else next.add(postId);
      return next;
    });
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
      <PageHeading
        title="Content"
        description="Your Instagram posts, on your storefront. Choose what to show, and tag what each post is selling."
        actions={
          connected ? (
            <Button
              variant="outline"
              onClick={() => syncMutation.mutate()}
              loading={syncMutation.isPending}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Bring in new posts
            </Button>
          ) : (
            <Button
              onClick={() => connectMutation.mutate()}
              loading={connectMutation.isPending}
            >
              <InstagramGlyph className="h-4 w-4" />
              Connect Instagram
            </Button>
          )
        }
      />

      {/* Connection state ----------------------------------------- */}
      {connection.isPending ? (
        <Skeleton className="mt-8 h-16 w-full" />
      ) : !connected ? (
        <Card padding="lg" className="mt-8">
          <div className="flex items-start gap-3.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-neutral-100 text-neutral-500">
              <InstagramGlyph className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-sm font-medium">
                Instagram
                <Badge
                  variant={
                    connection.data?.status === "EXPIRED" ||
                    connection.data?.status === "ERROR"
                      ? "danger"
                      : "neutral"
                  }
                  size="sm"
                >
                  {connection.data?.status === "EXPIRED"
                    ? "Reconnection needed"
                    : connection.data?.status === "ERROR"
                      ? "Error"
                      : "Not connected"}
                </Badge>
              </p>
              <p className="mt-1 text-xs leading-relaxed text-neutral-500">
                {connection.data?.message ??
                  "Connect your account and your posts come across on their own."}
              </p>
            </div>
          </div>
        </Card>
      ) : (
        <p className="mt-6 text-xs text-neutral-500">
          Connected as @{connection.data?.username}
          {library.data?.lastSyncedAt
            ? ` · last checked ${formatRelative(library.data.lastSyncedAt)}`
            : " · not synced yet"}
        </p>
      )}

      {/* Imported profile ----------------------------------------- */}
      <InstagramProfileCard />

      {/* Untagged warning ----------------------------------------- */}
      {counts && counts.untagged > 0 ? (
        <Card padding="md" className="mt-4 border-warning/40 bg-warning-soft">
          <p className="flex items-start gap-2 text-sm">
            <CircleAlert
              className="mt-0.5 h-4 w-4 shrink-0 text-warning"
              aria-hidden="true"
            />
            <span>
              {counts.untagged}{" "}
              {counts.untagged === 1 ? "post is" : "posts are"} on your profile
              with nothing tagged. Customers can see{" "}
              {counts.untagged === 1 ? "it" : "them"} but have nothing to tap.
            </span>
          </p>
        </Card>
      ) : null}

      {/* Filters --------------------------------------------------- */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={tab}
          onValueChange={(value) => setTab(value as StoreContentStatus | "ALL")}
        >
          <TabsList>
            {TABS.map((entry) => (
              <TabsTrigger key={entry.value} value={entry.value}>
                {entry.label}
                {counts && entry.value !== "ALL" ? (
                  <span className="ml-1.5 text-neutral-400">
                    {entry.value === "PENDING"
                      ? counts.pending
                      : entry.value === "VISIBLE"
                        ? counts.visible
                        : counts.hidden}
                  </span>
                ) : null}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      {/* Bulk actions ---------------------------------------------- */}
      {selected.size > 0 ? (
        <Card
          padding="md"
          className="sticky top-16 z-20 mt-4 flex flex-wrap items-center justify-between gap-3"
        >
          <p className="text-sm">{selected.size} selected</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              loading={visibilityMutation.isPending}
              onClick={() =>
                visibilityMutation.mutate({
                  postIds: [...selected],
                  status: "VISIBLE",
                })
              }
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              Show on profile
            </Button>
            <Button
              size="sm"
              variant="outline"
              loading={visibilityMutation.isPending}
              onClick={() =>
                visibilityMutation.mutate({
                  postIds: [...selected],
                  status: "HIDDEN",
                })
              }
            >
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              Hide
            </Button>
            <Button
              size="sm"
              loading={draftMutation.isPending}
              onClick={() => draftMutation.mutate([...selected])}
            >
              <Tag className="h-3.5 w-3.5" aria-hidden="true" />
              Make products
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSelected(new Set())}
            >
              Clear
            </Button>
          </div>
        </Card>
      ) : null}

      {/* Grid ------------------------------------------------------ */}
      <div className="mt-6">
        {library.isPending ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }, (_, index) => (
              <Skeleton key={index} className="aspect-4/5 w-full" />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <EmptyState
            icon={<Images className="h-5 w-5" />}
            title={
              posts.length === 0 ? "No content yet" : "Nothing in this view"
            }
            description={
              posts.length === 0
                ? connected
                  ? "Bring your Instagram posts in and they will appear here."
                  : "Connect Instagram and your existing posts come across — you do not have to upload them again."
                : "Try another tab."
            }
          />
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {shown.map((post) => (
              <ContentTile
                key={post.id}
                post={post}
                selected={selected.has(post.id)}
                onToggle={() => toggle(post.id)}
                onEdit={() => setEditing(post)}
                onRemove={() => removeMutation.mutate(post.id)}
              />
            ))}
          </ul>
        )}
      </div>

      <ContentPostEditor
        post={editing}
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      />
    </div>
  );
}

/**
 * One post in the grid.
 *
 * The tile says three things at a glance: whether it is on the profile,
 * whether anything is tagged, and how many pictures it carries. Those are the
 * three facts a seller curating a profile actually acts on.
 */
function ContentTile({
  post,
  selected,
  onToggle,
  onEdit,
  onRemove,
}: {
  post: StoreContentPost;
  selected: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const cover = post.images[0];
  const words = post.caption ?? post.sourceCaption ?? "";

  return (
    <li
      className={cn(
        "group relative overflow-hidden rounded-lg border bg-surface transition-colors",
        selected
          ? "border-neutral-900 ring-1 ring-neutral-900"
          : "border-neutral-200",
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={selected}
        className="block w-full text-left"
      >
        <div className="relative aspect-4/5 w-full bg-neutral-100">
          {cover ? (
            <Image
              src={cover.url}
              alt={words.slice(0, 120) || "Instagram post"}
              fill
              sizes="(min-width: 1024px) 22vw, 45vw"
              className="object-cover"
            />
          ) : null}

          <div className="absolute left-2 top-2 flex flex-wrap gap-1">
            <Badge
              size="sm"
              variant={
                post.status === "VISIBLE"
                  ? "success"
                  : post.status === "HIDDEN"
                    ? "neutral"
                    : "warning"
              }
            >
              {post.status === "VISIBLE"
                ? "On profile"
                : post.status === "HIDDEN"
                  ? "Hidden"
                  : "Not shown"}
            </Badge>
            {post.images.length > 1 ? (
              <Badge size="sm" variant="neutral">
                {post.images.length} photos
              </Badge>
            ) : null}
          </div>

          {post.productTags.length > 0 ? (
            <Badge
              size="sm"
              variant="neutral"
              className="absolute bottom-2 left-2"
            >
              <Tag className="h-3 w-3" aria-hidden="true" />
              {post.productTags.length}
            </Badge>
          ) : (
            <Badge
              size="sm"
              variant="warning"
              className="absolute bottom-2 left-2"
            >
              Nothing tagged
            </Badge>
          )}
        </div>
      </button>

      <div className="space-y-1.5 p-3">
        <p className="line-clamp-2 text-xs leading-relaxed text-neutral-600">
          {post.headline || words || "No caption"}
        </p>
        <p className="text-2xs text-neutral-400">{formatDate(post.postedAt)}</p>
        <Separator className="my-2" />
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" onClick={onEdit}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Remove from library"
            onClick={onRemove}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </li>
  );
}
