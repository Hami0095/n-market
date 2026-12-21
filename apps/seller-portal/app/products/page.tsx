"use client";

import type { ProductStatus } from "@marketplace/types";
import {
  Badge,
  Button,
  Card,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  Input,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
  formatMoney,
  toast,
} from "@marketplace/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Boxes,
  Eye,
  EyeOff,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Suspense, useState } from "react";
import { InstagramGlyph } from "@marketplace/ui";
import { PageHeading } from "../../components/layout/portal-shell";
import { productsApi } from "../../lib/api";

const STATUS_TABS: Array<{ value: ProductStatus | "ALL"; label: string }> = [
  { value: "ALL", label: "All" },
  { value: "PUBLISHED", label: "Published" },
  { value: "DRAFT", label: "Drafts" },
  { value: "ARCHIVED", label: "Archived" },
];

export default function ProductsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8">
          <Skeleton className="h-10 w-48" />
        </div>
      }
    >
      <ProductsScreen />
    </Suspense>
  );
}

function ProductsScreen() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<ProductStatus | "ALL">("ALL");
  const [term, setTerm] = useState("");

  const products = useQuery({
    queryKey: ["seller-products", status, term],
    queryFn: () => productsApi.listMyProducts({ status, q: term || undefined }),
    retry: false,
  });

  const draftCount = useQuery({
    queryKey: ["seller-products", "DRAFT", ""],
    queryFn: () => productsApi.listMyProducts({ status: "DRAFT" }),
    retry: false,
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, next }: { id: string; next: ProductStatus }) =>
      productsApi.setProductStatus(id, next),
    onSuccess: (_data, variables) => {
      toast.success(
        variables.next === "PUBLISHED"
          ? "Product published"
          : "Product unpublished",
      );
      void queryClient.invalidateQueries({ queryKey: ["seller-products"] });
    },
    onError: (error) =>
      toast.error("Couldn't change the status", {
        description:
          error instanceof Error ? error.message : "Please try again.",
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => productsApi.deleteProduct(id),
    onSuccess: () => {
      toast.success("Product deleted");
      void queryClient.invalidateQueries({ queryKey: ["seller-products"] });
    },
    onError: (error) =>
      toast.error("Couldn't delete the product", {
        description:
          error instanceof Error ? error.message : "Please try again.",
      }),
  });

  const items = products.data ?? [];

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
      <PageHeading
        title="Products"
        description="Your catalogue. Drafts are only visible to you until you publish them."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/products/import">
                <InstagramGlyph className="h-4 w-4" />
                Import
              </Link>
            </Button>
            <Button asChild>
              <Link href="/products/new">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add product
              </Link>
            </Button>
          </>
        }
      />

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={status}
          onValueChange={(next) => setStatus(next as ProductStatus | "ALL")}
        >
          <TabsList className="border-b-0">
            {STATUS_TABS.map((tab) => (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                count={
                  tab.value === "DRAFT" ? draftCount.data?.length : undefined
                }
              >
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="w-full sm:w-64">
          <label className="sr-only" htmlFor="product-search">
            Search your products
          </label>
          <Input
            id="product-search"
            type="search"
            inputSize="sm"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Search products"
            leading={<Search className="h-4 w-4" aria-hidden="true" />}
          />
        </div>
      </div>

      <Card padding="none" className="mt-6 overflow-hidden">
        {products.isPending ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-16 w-full" />
            ))}
          </div>
        ) : products.isError ? (
          <EmptyState
            variant="inline"
            icon={<Boxes className="h-6 w-6" aria-hidden="true" />}
            title="We couldn't load your products"
            description="The catalogue service didn't respond. Your products are safe."
            action={
              <Button
                onClick={() => products.refetch()}
                loading={products.isFetching}
              >
                Try again
              </Button>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            variant="inline"
            icon={<Boxes className="h-6 w-6" aria-hidden="true" />}
            title={
              term
                ? `Nothing matches "${term}"`
                : status === "DRAFT"
                  ? "No drafts"
                  : "No products yet"
            }
            description={
              term
                ? "Try a different search."
                : "Add your first product, or import what you have already posted on Instagram."
            }
            action={
              !term ? (
                <>
                  <Button asChild>
                    <Link href="/products/new">Add a product</Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href="/products/import">Import from Instagram</Link>
                  </Button>
                </>
              ) : null
            }
          />
        ) : (
          <ul className="divide-y divide-neutral-200">
            {items.map((product) => {
              const needsPricing =
                product.source === "INSTAGRAM_IMPORT" &&
                product.status === "DRAFT";

              return (
                <li
                  key={product.id}
                  className="group flex items-center gap-4 px-4 py-3.5 transition-colors duration-150 hover:bg-neutral-50 sm:px-5"
                >
                  <Link
                    href={`/products/${product.id}`}
                    className="relative h-14 w-11 shrink-0 overflow-hidden rounded-md bg-neutral-100"
                  >
                    {product.images[0] ? (
                      <Image
                        src={product.images[0].url}
                        alt=""
                        fill
                        sizes="44px"
                        className="object-cover"
                      />
                    ) : null}
                  </Link>

                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/products/${product.id}`}
                      className="line-clamp-1 text-sm font-medium hover:underline"
                    >
                      {product.name}
                    </Link>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500">
                      <span>{product.categoryName ?? "Uncategorised"}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {product.stockOnHand} in stock
                      </span>
                      {product.variants.length > 0 ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {product.variants.length} variants
                          </span>
                        </>
                      ) : null}
                    </p>
                  </div>

                  <span className="hidden text-sm font-medium tabular-nums sm:block">
                    {needsPricing ? (
                      <span className="text-warning">Needs a price</span>
                    ) : (
                      formatMoney(product.price)
                    )}
                  </span>

                  <Badge
                    variant={
                      product.status === "PUBLISHED"
                        ? "success"
                        : product.status === "DRAFT"
                          ? "warning"
                          : "neutral"
                    }
                    size="sm"
                  >
                    {product.status === "PUBLISHED"
                      ? "Live"
                      : product.status === "DRAFT"
                        ? "Draft"
                        : "Archived"}
                  </Badge>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Actions for ${product.name}`}
                      >
                        <MoreHorizontal
                          className="h-4 w-4"
                          aria-hidden="true"
                        />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem asChild>
                        <Link href={`/products/${product.id}`}>
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                          Edit
                        </Link>
                      </DropdownMenuItem>
                      {product.status === "PUBLISHED" ? (
                        <DropdownMenuItem
                          onSelect={() =>
                            statusMutation.mutate({
                              id: product.id,
                              next: "DRAFT",
                            })
                          }
                        >
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                          Unpublish
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem
                          onSelect={() =>
                            statusMutation.mutate({
                              id: product.id,
                              next: "PUBLISHED",
                            })
                          }
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                          Publish
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        destructive
                        onSelect={() => {
                          if (
                            window.confirm(
                              `Delete "${product.name}"? This cannot be undone. Past orders containing it are unaffected.`,
                            )
                          ) {
                            deleteMutation.mutate(product.id);
                          }
                        }}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
