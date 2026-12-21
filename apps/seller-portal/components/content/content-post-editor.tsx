"use client";

import type { StoreContentPost } from "@marketplace/types";
import {
  Badge,
  Button,
  Drawer,
  DrawerContent,
  DrawerPresence,
  Field,
  Input,
  Separator,
  Textarea,
  cn,
  formatDate,
  formatMoney,
  toast,
} from "@marketplace/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink, Plus, Search, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { contentApi, productsApi } from "../../lib/api";

/**
 * Editing one post.
 *
 * Two jobs, in the order a seller cares about: what the post says, and what it
 * sells. Tagging is the point of the screen — a post with nothing tagged is a
 * nice picture a customer cannot buy from — so the product picker is not
 * hidden behind a second step.
 */
export function ContentPostEditor({
  post,
  open,
  onOpenChange,
}: {
  post: StoreContentPost | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [headline, setHeadline] = useState("");
  const [caption, setCaption] = useState("");
  const [tagged, setTagged] = useState<string[]>([]);
  const [term, setTerm] = useState("");

  // Re-seed the form whenever a different post is opened, so the drawer never
  // shows one post's words over another post's pictures.
  useEffect(() => {
    if (!post) return;
    setHeadline(post.headline ?? "");
    setCaption(post.caption ?? "");
    setTagged(post.productTags.map((tag) => tag.productId));
    setTerm("");
  }, [post]);

  const products = useQuery({
    queryKey: ["seller-products", "ALL", ""],
    queryFn: () => productsApi.listMyProducts({ status: "ALL" }),
    enabled: open,
    retry: false,
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!post) throw new Error("No post is open.");
      await contentApi.updatePost(post.id, {
        headline: headline.trim() || null,
        caption: caption.trim() || null,
      });
      // Tags are a separate endpoint because they replace a set rather than
      // patch a field; both are needed for one logical save.
      await contentApi.setProductTags(post.id, tagged);
    },
    onSuccess: () => {
      toast.success("Post updated");
      void queryClient.invalidateQueries({ queryKey: ["content-library"] });
      onOpenChange(false);
    },
    onError: (error) =>
      toast.error("Couldn't save this post", {
        description:
          error instanceof Error ? error.message : "Nothing was changed.",
      }),
  });

  const catalogue = useMemo(() => products.data ?? [], [products.data]);
  const matches = useMemo(() => {
    const needle = term.trim().toLowerCase();
    if (!needle) return catalogue.slice(0, 8);
    return catalogue
      .filter((product) => product.name.toLowerCase().includes(needle))
      .slice(0, 8);
  }, [catalogue, term]);

  const taggedProducts = tagged
    .map((id) => catalogue.find((product) => product.id === id))
    .filter((product): product is NonNullable<typeof product> =>
      Boolean(product),
    );

  function toggleTag(productId: string) {
    setTagged((current) =>
      current.includes(productId)
        ? current.filter((id) => id !== productId)
        : current.length >= 12
          ? current
          : [...current, productId],
    );
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerPresence open={open}>
        <DrawerContent side="right" title="Edit post">
          {post ? (
            <div className="space-y-6 pb-8">
              {/* Pictures ------------------------------------------- */}
              <div className="flex gap-2 overflow-x-auto pb-1">
                {post.images.map((image) => (
                  <div
                    key={image.id}
                    className="relative h-28 w-24 shrink-0 overflow-hidden rounded-md bg-neutral-100"
                  >
                    <Image
                      src={image.url}
                      alt=""
                      fill
                      sizes="96px"
                      className="object-cover"
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                <Badge size="sm" variant="neutral">
                  {post.source === "INSTAGRAM" ? "From Instagram" : "Uploaded"}
                </Badge>
                <span>Posted {formatDate(post.postedAt)}</span>
                {post.permalink ? (
                  <a
                    href={post.permalink}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-neutral-700"
                  >
                    View on Instagram
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                ) : null}
              </div>

              <Separator />

              {/* Words ---------------------------------------------- */}
              <Field
                label="Headline"
                hint="Shown over the tile on your profile. Optional."
              >
                {(field) => (
                  <Input
                    {...field}
                    value={headline}
                    maxLength={120}
                    placeholder="The ajrak edit"
                    onChange={(event) => setHeadline(event.target.value)}
                  />
                )}
              </Field>

              <Field
                label="Caption"
                hint={
                  post.sourceCaption
                    ? "Leave this empty to use your Instagram caption as it is."
                    : "Optional."
                }
              >
                {(field) => (
                  <Textarea
                    {...field}
                    value={caption}
                    maxLength={2200}
                    rows={4}
                    placeholder={
                      post.sourceCaption ?? "Say something about this"
                    }
                    onChange={(event) => setCaption(event.target.value)}
                  />
                )}
              </Field>

              {post.sourceCaption && caption.trim() ? (
                <p className="rounded-md bg-neutral-50 p-3 text-xs leading-relaxed text-neutral-500">
                  <span className="font-medium text-neutral-600">
                    Your Instagram caption:
                  </span>{" "}
                  {post.sourceCaption}
                </p>
              ) : null}

              <Separator />

              {/* Tagging -------------------------------------------- */}
              <div>
                <h3 className="text-sm font-medium">Products in this post</h3>
                <p className="mt-1 text-xs leading-relaxed text-neutral-500">
                  Tag what is actually in the picture. Customers tap a tile and
                  go straight to the product.
                </p>

                {taggedProducts.length > 0 ? (
                  <ul className="mt-3 space-y-2">
                    {taggedProducts.map((product) => (
                      <li
                        key={product.id}
                        className="flex items-center gap-3 rounded-md border border-neutral-200 p-2"
                      >
                        <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded bg-neutral-100">
                          {product.images[0] ? (
                            <Image
                              src={product.images[0].url}
                              alt=""
                              fill
                              sizes="44px"
                              className="object-cover"
                            />
                          ) : null}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm">{product.name}</p>
                          <p className="text-xs text-neutral-500">
                            {formatMoney(product.price)}
                            {product.status !== "PUBLISHED" ? (
                              <span className="ml-2 text-warning">
                                Draft — hidden from customers
                              </span>
                            ) : null}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${product.name}`}
                          onClick={() => toggleTag(product.id)}
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 rounded-md border border-dashed border-neutral-300 p-3 text-xs text-neutral-500">
                    Nothing tagged yet. This post will show on your profile but
                    customers will have nothing to tap.
                  </p>
                )}

                <div className="mt-4">
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400"
                      aria-hidden="true"
                    />
                    <Input
                      value={term}
                      placeholder="Search your products"
                      className="pl-9"
                      onChange={(event) => setTerm(event.target.value)}
                    />
                  </div>

                  <ul className="mt-2 space-y-1">
                    {matches.map((product) => {
                      const isTagged = tagged.includes(product.id);
                      return (
                        <li key={product.id}>
                          <button
                            type="button"
                            onClick={() => toggleTag(product.id)}
                            className={cn(
                              "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors",
                              isTagged
                                ? "bg-neutral-100 text-neutral-900"
                                : "hover:bg-neutral-50",
                            )}
                          >
                            {isTagged ? (
                              <Check
                                className="h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                              />
                            ) : (
                              <Plus
                                className="h-3.5 w-3.5 shrink-0 text-neutral-400"
                                aria-hidden="true"
                              />
                            )}
                            <span className="truncate">{product.name}</span>
                          </button>
                        </li>
                      );
                    })}
                    {products.isPending ? (
                      <li className="px-2 py-1.5 text-xs text-neutral-500">
                        Loading your products…
                      </li>
                    ) : null}
                    {!products.isPending && matches.length === 0 ? (
                      <li className="px-2 py-1.5 text-xs text-neutral-500">
                        No products match that.
                      </li>
                    ) : null}
                  </ul>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button variant="ghost" onClick={() => onOpenChange(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => saveMutation.mutate()}
                  loading={saveMutation.isPending}
                >
                  Save post
                </Button>
              </div>
            </div>
          ) : null}
        </DrawerContent>
      </DrawerPresence>
    </Drawer>
  );
}
