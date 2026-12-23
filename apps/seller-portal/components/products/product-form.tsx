"use client";

import type { Category, ProductDetail } from "@marketplace/types";
import {
  Button,
  Card,
  Field,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SwitchRow,
  Textarea,
  toast,
} from "@marketplace/ui";
import {
  productSchema,
  type ProductInput,
} from "@marketplace/validation/commerce";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { productsApi } from "../../lib/api";
import { ProductImageUploader } from "./product-image-uploader";
import { VariantEditor, type DraftVariant } from "./variant-editor";

/**
 * Create / edit form for a product.
 *
 * Prices are entered in whole rupees. The form validates with the shared
 * schema so the seller gets immediate feedback, but the server validates again
 * and is the only authority on what is stored.
 */
export function ProductForm({
  product,
  categories,
}: {
  product?: ProductDetail;
  categories: Category[];
}) {
  const router = useRouter();
  const isEdit = Boolean(product);
  const [variants, setVariants] = useState<DraftVariant[]>(
    product?.variants.map((variant) => ({
      id: variant.id,
      name: variant.name,
      sku: variant.sku ?? "",
      stockOnHand: variant.stockOnHand,
    })) ?? [],
  );
  const [imageUrls, setImageUrls] = useState<string[]>(
    product?.images.map((img) => img.url) ?? [],
  );
  const [submitError, setSubmitError] = useState<string | null>(null);

  const form = useForm<ProductInput>({
    resolver: zodResolver(productSchema),
    mode: "onBlur",
    defaultValues: {
      name: product?.name ?? "",
      description: product?.description ?? "",
      price: product ? Number(product.price.amount) : 0,
      compareAtPrice: product?.compareAtPrice
        ? Number(product.compareAtPrice.amount)
        : null,
      categoryId: product?.categoryId ?? null,
      stockOnHand: product?.stockOnHand ?? 0,
      status: product?.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
    },
  });

  const status = form.watch("status");
  const usesVariants = variants.length > 0;

  async function onSubmit(values: ProductInput) {
    setSubmitError(null);
    try {
      if (isEdit && product) {
        await productsApi.updateProduct(product.id, values, variants, imageUrls);
        toast.success("Product updated", { description: values.name });
      } else {
        await productsApi.createProduct(values, variants, imageUrls);
        toast.success("Product created", { description: values.name });
      }
      router.push("/products");
      router.refresh();
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? `We couldn't save this product. ${error.message}`
          : "We couldn't save this product. Nothing was changed.",
      );
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
      {/* Basics ---------------------------------------------------- */}
      <Card padding="lg">
        <h2 className="text-sm font-medium">Basics</h2>
        <Separator className="my-5" />
        <div className="grid gap-4">
          <Field
            label="Product name"
            error={form.formState.errors.name?.message}
          >
            {(props) => (
              <Input
                {...props}
                {...form.register("name")}
                placeholder="Block-Print Lawn Kurta — Sage"
              />
            )}
          </Field>

          <Field
            label="Description"
            error={form.formState.errors.description?.message}
            hint="Describe the fabric, fit and care. Customers cannot touch the item, so this is what they go on."
          >
            {(props) => (
              <Textarea
                {...props}
                {...form.register("description")}
                rows={6}
                placeholder="A straight-cut lawn kurta, hand-block printed…"
              />
            )}
          </Field>

          <Field
            label="Category"
            error={form.formState.errors.categoryId?.message}
          >
            {(props) => (
              <Controller
                control={form.control}
                name="categoryId"
                render={({ field }) => (
                  <Select
                    value={field.value ?? ""}
                    onValueChange={field.onChange}
                  >
                    <SelectTrigger
                      id={props.id}
                      aria-invalid={props["aria-invalid"]}
                    >
                      <SelectValue placeholder="Choose a category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((category) => (
                        <SelectItem key={category.id} value={category.id}>
                          {category.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            )}
          </Field>
        </div>
      </Card>

      {/* Images ---------------------------------------------------- */}
      <Card padding="lg">
        <h2 className="text-sm font-medium">Images</h2>
        <p className="mt-1 text-xs leading-relaxed text-neutral-500">
          The first image is used across Trinklin. Square or portrait
          photographs work best.
        </p>
        <Separator className="my-5" />
        <ProductImageUploader
          initialImages={product?.images ?? []}
          onImagesChange={setImageUrls}
        />
      </Card>

      {/* Pricing --------------------------------------------------- */}
      <Card padding="lg">
        <h2 className="text-sm font-medium">Pricing</h2>
        <Separator className="my-5" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Price (PKR)"
            error={form.formState.errors.price?.message}
            hint="Whole rupees."
          >
            {(props) => (
              <Input
                {...props}
                {...form.register("price", { valueAsNumber: true })}
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                placeholder="4850"
              />
            )}
          </Field>
          <Field
            label="Original price (PKR)"
            optional
            error={form.formState.errors.compareAtPrice?.message}
            hint="Shown struck through, to display a discount."
          >
            {(props) => (
              <Input
                {...props}
                {...form.register("compareAtPrice", {
                  setValueAs: (value) =>
                    value === "" || value === null ? null : Number(value),
                })}
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                placeholder="6200"
              />
            )}
          </Field>
        </div>
      </Card>

      {/* Stock and variants ---------------------------------------- */}
      <Card padding="lg">
        <h2 className="text-sm font-medium">Stock</h2>
        <Separator className="my-5" />

        <VariantEditor variants={variants} onChange={setVariants} />

        {!usesVariants ? (
          <div className="mt-5 max-w-xs">
            <Field
              label="Units in stock"
              error={form.formState.errors.stockOnHand?.message}
            >
              {(props) => (
                <Input
                  {...props}
                  {...form.register("stockOnHand", { valueAsNumber: true })}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  placeholder="12"
                />
              )}
            </Field>
          </div>
        ) : (
          <p className="mt-5 text-xs leading-relaxed text-neutral-500">
            Stock is tracked per variant above. The product&rsquo;s total is the
            sum of its variants.
          </p>
        )}
      </Card>

      {/* Publishing ------------------------------------------------ */}
      <Card padding="lg">
        <h2 className="text-sm font-medium">Publishing</h2>
        <Separator className="my-5" />
        <Controller
          control={form.control}
          name="status"
          render={({ field }) => (
            <SwitchRow
              label="Published"
              description={
                field.value === "PUBLISHED"
                  ? "Visible on your storefront and across Trinklin."
                  : "Saved as a draft. Only you can see it."
              }
              checked={field.value === "PUBLISHED"}
              onCheckedChange={(checked) =>
                field.onChange(checked ? "PUBLISHED" : "DRAFT")
              }
            />
          )}
        />
      </Card>

      {submitError ? (
        <p
          role="alert"
          className="rounded-md bg-danger-soft p-3.5 text-sm leading-relaxed text-danger"
        >
          {submitError}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          size="lg"
          loading={form.formState.isSubmitting}
          loadingLabel="Saving"
        >
          {isEdit
            ? "Save changes"
            : status === "PUBLISHED"
              ? "Publish product"
              : "Save draft"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="lg"
          onClick={() => router.push("/products")}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
