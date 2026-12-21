"use client";

import { Button, Skeleton } from "@marketplace/ui";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { PageHeading } from "../../../components/layout/portal-shell";
import { ProductForm } from "../../../components/products/product-form";
import { productsApi } from "../../../lib/api";

export default function NewProductPage() {
  const categories = useQuery({
    queryKey: ["seller-categories"],
    queryFn: () => productsApi.listCategories(),
    retry: false,
  });

  return (
    <div className="mx-auto max-w-3xl px-5 py-8 sm:px-8 sm:py-10">
      <Button asChild variant="ghost" size="sm" className="-ml-3 mb-5">
        <Link href="/products">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Products
        </Link>
      </Button>

      <PageHeading
        title="Add a product"
        description="Save it as a draft while you work, then publish when it's ready."
      />

      <div className="mt-8">
        {categories.isPending ? (
          <Skeleton className="h-96 w-full" />
        ) : (
          <ProductForm categories={categories.data ?? []} />
        )}
      </div>
    </div>
  );
}
