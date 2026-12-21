import { z } from "zod";

/**
 * Seller catalogue schemas.
 *
 * Prices are whole rupees held as integers: a price is money, and money is not
 * a float. Stock is per variant, because that is where it is actually held.
 */

export const catalogueVariantSchema = z
  .object({
    id: z.string().uuid().optional(),
    /** Shown to the customer, e.g. "Medium / Indigo". */
    label: z.string().trim().min(1, "Name this option.").max(80),
    sku: z
      .string()
      .trim()
      .min(1, "Give this option a SKU.")
      .max(64)
      .regex(/^[A-Za-z0-9._-]+$/, "Letters, numbers, dots and dashes only."),
    price: z
      .number({ invalid_type_error: "Enter a price in rupees." })
      .int("Enter a whole number of rupees.")
      .min(1, "Price must be at least PKR 1.")
      .max(10_000_000),
    stock: z
      .number({ invalid_type_error: "Enter a stock count." })
      .int("Stock must be a whole number.")
      .min(0, "Stock cannot be negative.")
      .max(1_000_000),
  })
  .strict();

export const catalogueProductSchema = z
  .object({
    name: z.string().trim().min(2, "Give the product a name.").max(140),
    description: z.string().trim().max(5000).nullable().optional(),
    categoryId: z.string().uuid().nullable().optional(),
    /** Draft products are invisible to customers. */
    published: z.boolean().default(false),
    variants: z
      .array(catalogueVariantSchema)
      .min(1, "A product needs at least one option with a price and stock.")
      .max(50)
      .refine(
        (variants) =>
          new Set(variants.map((variant) => variant.sku.toLowerCase())).size ===
          variants.length,
        "Each option needs its own SKU.",
      ),
    images: z
      .array(
        z
          .object({
            url: z
              .string()
              .trim()
              .max(2048)
              .refine(
                (value) =>
                  value.startsWith("/uploads/") || /^https:\/\//i.test(value),
                "Images must be uploaded here or served over https.",
              ),
            position: z.number().int().min(0).max(20),
          })
          .strict(),
      )
      .max(10)
      .optional(),
  })
  .strict();

export type CatalogueVariantInput = z.infer<typeof catalogueVariantSchema>;
export type CatalogueProductInput = z.infer<typeof catalogueProductSchema>;
