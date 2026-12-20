"use client";

import { Badge, Button, EmptyState, Skeleton } from "@marketplace/ui";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Boxes } from "lucide-react";
import Link from "next/link";
import { use } from "react";
import { PageHeading } from "../../../components/layout/portal-shell";
import { ProductForm } from "../../../components/products/product-form";
import { productsApi } from "../../../lib/api";

export default function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);

  const product = useQuery({
    queryKey: ["seller-product", id],
    queryFn: () => productsApi.getMyProduct(id),
    retry: false,
  });

  const categories = useQuery({
    queryKey: ["seller-categories"],
    queryFn: () => productsApi.listCategories(),
    retry: false,
  });

  const isImportedDraft =
    product.data?.source === "INSTAGRAM_IMPORT" &&
    product.data.status === "DRAFT";

  return (
    <div className="mx-auto max-w-3xl px-5 py-8 sm:px-8 sm:py-10">
      <Button asChild variant="ghost" size="sm" className="-ml-3 mb-5">
        <Link href="/products">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Products
        </Link>
      </Button>

      {product.isPending || categories.isPending ? (
        <>
          <Skeleton className="h-9 w-72" />
          <Skeleton className="mt-8 h-96 w-full" />
        </>
      ) : product.isError ? (
        <EmptyState
          icon={<Boxes className="h-6 w-6" aria-hidden="true" />}
          title="We couldn't load this product"
          description="It may have been deleted, or the catalogue service didn't respond."
          action={
            <Button asChild variant="outline">
              <Link href="/products">Back to products</Link>
            </Button>
          }
        />
      ) : (
        <>
          <PageHeading
            title={product.data.name}
            description={
              isImportedDraft
                ? undefined
                : "Changes go live as soon as you save, if the product is published."
            }
            actions={
              <Badge
                variant={
                  product.data.status === "PUBLISHED" ? "success" : "warning"
                }
              >
                {product.data.status === "PUBLISHED" ? "Live" : "Draft"}
              </Badge>
            }
          />

          {isImportedDraft ? (
            <div className="mt-5 rounded-md bg-warning-soft p-4 text-sm leading-relaxed text-warning">
              <p className="font-medium">
                Imported from Instagram — needs your confirmation
              </p>
              <p className="mt-1.5">
                We copied the caption and photos from your post. A post
                doesn&rsquo;t contain a price, a stock count or sizes, so we
                haven&rsquo;t guessed them. Set those below, check the title and
                description read well, then publish.
              </p>
            </div>
          ) : null}

          <div className="mt-8">
            <ProductForm
              product={product.data}
              categories={categories.data ?? []}
            />
          </div>
        </>
      )}
    </div>
  );
}
