import { z } from "zod";

/**
 * Which posts to import.
 *
 * Instagram's media ids, not our own post ids, because that is what the import
 * picker holds. They are opaque numeric strings, so the shape is checked
 * rather than the value — the service resolves them against this store's own
 * library, which is what actually prevents reaching another seller's posts.
 */
export const instagramImportSchema = z
  .object({
    postIds: z
      .array(
        z
          .string()
          .trim()
          .min(1)
          .max(64)
          .regex(/^[A-Za-z0-9_-]+$/),
      )
      .min(1, "Select at least one post.")
      .max(50),
  })
  .strict();

export type InstagramImportInput = z.infer<typeof instagramImportSchema>;

/**
 * Which imported profile fields the seller wants shown in public.
 *
 * Both are optional so a screen can send one switch without restating the
 * other, but at least one must be present — an empty body is a mistake, not a
 * request to change nothing. `.strict()` keeps this from becoming a back door
 * for writing other profile fields.
 */
export const instagramProfilePreferencesSchema = z
  .object({
    useBiography: z.boolean().optional(),
    usePicture: z.boolean().optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.useBiography !== undefined || value.usePicture !== undefined,
    { message: "Choose at least one setting to change." },
  );

export type InstagramProfilePreferencesInput = z.infer<
  typeof instagramProfilePreferencesSchema
>;
