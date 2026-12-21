import { z } from "zod";

/**
 * Store content library schemas.
 *
 * Everything a seller supplies here is plain text, ids or booleans. There is
 * deliberately no field that accepts markup, a URL to render, a price or a
 * stock count: content links to products, it does not restate them.
 */

export const contentStatusSchema = z.enum(["PENDING", "VISIBLE", "HIDDEN"]);

export const contentPostUpdateSchema = z
  .object({
    /** Plain text shown over the tile. */
    headline: z.string().trim().max(120).nullable().optional(),
    /**
     * The seller's own caption. Instagram's original is kept separately, so
     * clearing this falls back to the imported wording rather than to nothing.
     */
    caption: z.string().trim().max(2200).nullable().optional(),
    status: contentStatusSchema.optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to change.",
  );

/**
 * The products tagged in one post.
 *
 * The whole set is sent, not a delta, so the order the seller sees is the
 * order that gets stored. Products are checked against the same store
 * server-side; an id from another store is rejected, not silently dropped.
 */
export const contentProductTagsSchema = z
  .object({
    productIds: z
      .array(z.string().uuid())
      .max(12, "Tag up to 12 products in one post.")
      .refine(
        (ids) => new Set(ids).size === ids.length,
        "A product can only be tagged once in a post.",
      ),
  })
  .strict();

/** Bulk visibility change from the content grid's selection. */
export const contentVisibilitySchema = z
  .object({
    postIds: z
      .array(z.string().uuid())
      .min(1, "Select at least one post.")
      .max(100),
    status: contentStatusSchema,
  })
  .strict();

/** Manual order of the profile grid, most prominent first. */
export const contentReorderSchema = z
  .object({
    postIds: z.array(z.string().uuid()).min(1).max(500),
  })
  .strict();

/**
 * Turning content into catalogue.
 *
 * A post carries pictures and words only, so the seller must supply the name,
 * price and stock the post cannot contain. The draft is created unpublished
 * regardless of what the client sends — there is no field here to publish it.
 */
export const contentToDraftSchema = z
  .object({
    postIds: z
      .array(z.string().uuid())
      .min(1, "Select at least one post.")
      .max(50),
  })
  .strict();

export type ContentPostUpdateInput = z.infer<typeof contentPostUpdateSchema>;
export type ContentProductTagsInput = z.infer<typeof contentProductTagsSchema>;
export type ContentVisibilityInput = z.infer<typeof contentVisibilitySchema>;
export type ContentReorderInput = z.infer<typeof contentReorderSchema>;
export type ContentToDraftInput = z.infer<typeof contentToDraftSchema>;
