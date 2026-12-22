import { z } from "zod";

/**
 * Storefront, onboarding and delegated-access schemas.
 *
 * These are the SERVER's validation of seller-supplied configuration. The
 * frontend uses them too, for immediate feedback, but the server validates
 * every payload again — client-side validation is a convenience, never a trust
 * boundary.
 *
 * Note what is absent: there is no field anywhere here that accepts HTML, CSS
 * or script. Sellers choose from fixed sets and supply text, hex colours and
 * image URLs. Nothing a seller submits is ever executed or injected as markup.
 */

const hexColorSchema = z
  .string()
  .trim()
  .regex(
    /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/,
    "Use a hex colour like #C8F169.",
  );

/** Our own uploaded images, or an https URL. Never javascript: or data:. */
const imageUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (value) => value.startsWith("/uploads/") || /^https:\/\//i.test(value),
    "Images must be uploaded here or served over https.",
  );

export const storefrontThemePresetSchema = z.enum([
  "MINIMAL_LUXURY",
  "FASHION_EDITORIAL",
  "STREETWEAR_BOLD",
  "MODERN_COLORFUL",
  "CLEAN_TECH",
]);

export const storefrontFontPresetSchema = z.enum([
  "DEFAULT",
  "GROTESK",
  "EDITORIAL_SERIF",
  "TECH_MONO",
]);

export const storefrontBrandColorsSchema = z
  .object({
    primary: hexColorSchema,
    secondary: hexColorSchema,
    accent: hexColorSchema,
    background: hexColorSchema,
  })
  .strict();

export const storefrontThemeSchema = z
  .object({
    preset: storefrontThemePresetSchema,
    font: storefrontFontPresetSchema,
    colors: storefrontBrandColorsSchema,
    header: z.enum(["STANDARD", "CENTERED", "MINIMAL"]),
    productCard: z.enum(["QUIET", "FRAMED", "OVERLAY"]),
    button: z.enum(["SOLID", "OUTLINE", "PILL"]),
    grid: z.enum(["SPACIOUS", "BALANCED", "DENSE"]),
    productGridColumns: z.union([z.literal(2), z.literal(3), z.literal(4)]),
  })
  .strict();

export const storefrontSectionKindSchema = z.enum([
  "HERO",
  "PROMO",
  "FEATURED_PRODUCTS",
  "FEATURED_COLLECTIONS",
  "CATEGORY_NAV",
  "NEW_ARRIVALS",
  "BEST_SELLERS",
  "BRAND_INTRO",
]);

export const storefrontSectionSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    kind: storefrontSectionKindSchema,
    enabled: z.boolean(),
    content: z
      .object({
        heading: z.string().trim().max(120).optional(),
        subheading: z.string().trim().max(200).optional(),
        body: z.string().trim().max(1200).optional(),
        imageUrl: imageUrlSchema.nullable().optional(),
        ctaLabel: z.string().trim().max(40).optional(),
        /** Internal links only — an absolute URL here would be an open redirect. */
        ctaHref: z
          .string()
          .trim()
          .max(200)
          .regex(
            /^\/[A-Za-z0-9/_?=&.-]*$/,
            "Use a link within your storefront.",
          )
          .optional(),
        itemIds: z.array(z.string().trim().min(1).max(64)).max(24).optional(),
        limit: z.number().int().min(1).max(24).optional(),
      })
      .strict(),
  })
  .strict();

export const storefrontHomepageSchema = z
  .object({
    sections: z
      .array(storefrontSectionSchema)
      .max(12)
      .refine(
        (sections) =>
          new Set(sections.map((section) => section.id)).size ===
          sections.length,
        "Each section must appear once.",
      ),
  })
  .strict();

export const storefrontConfigSchema = z
  .object({
    theme: storefrontThemeSchema,
    homepage: storefrontHomepageSchema,
  })
  .strict();

export type StorefrontThemeInput = z.infer<typeof storefrontThemeSchema>;
export type StorefrontHomepageInput = z.infer<typeof storefrontHomepageSchema>;
export type StorefrontConfigInput = z.infer<typeof storefrontConfigSchema>;

/* ------------------------------------------------------------------ */
/* Onboarding                                                          */
/* ------------------------------------------------------------------ */

export const storeHandleSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Pick at least 3 characters.")
  .max(30, "Keep it under 30 characters.")
  .regex(
    /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/,
    "Use lowercase letters, numbers and hyphens only.",
  );

/**
 * Step 1 of onboarding.
 *
 * Only the store name and handle are required — everything a seller can add
 * later is optional, so nobody is blocked at the first screen.
 */
export const onboardingBusinessSchema = z
  .object({
    storeName: z.string().trim().min(2, "Give your store a name.").max(120),
    username: storeHandleSchema,
    categoryId: z.string().trim().min(1).max(64).nullable().optional(),
    instagramUsername: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9._]{1,30}$/, "That is not a valid Instagram username.")
      .nullable()
      .optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    contactEmail: z.string().trim().email().max(254).nullable().optional(),
    contactPhone: z.string().trim().min(8).max(24).nullable().optional(),
  })
  .strict();

export const onboardingStepSchema = z.enum([
  "BUSINESS",
  "BRAND",
  "CATALOGUE",
  "REVIEW",
  "COMPLETE",
]);

/** Autosave payload: a step plus whatever has been filled in so far. */
export const onboardingProgressSchema = z
  .object({
    step: onboardingStepSchema,
    business: onboardingBusinessSchema.partial().optional(),
  })
  .strict();

export type OnboardingBusinessInput = z.infer<typeof onboardingBusinessSchema>;
export type OnboardingProgressInput = z.infer<typeof onboardingProgressSchema>;

/* ------------------------------------------------------------------ */
/* Assistance and delegated access                                     */
/* ------------------------------------------------------------------ */

export const delegatedPermissionSchema = z.enum([
  "STORE_PROFILE_EDIT",
  "STORE_BRANDING_EDIT",
  "STORE_THEME_MANAGE",
  "STORE_HOMEPAGE_MANAGE",
  "PRODUCT_CREATE",
  "PRODUCT_EDIT",
  "PRODUCT_IMAGE_MANAGE",
  "CATALOGUE_MANAGE",
  "STORE_CONTENT_MANAGE",
]);

export const assistanceRequestSchema = z
  .object({
    note: z.string().trim().max(1000).optional(),
  })
  .strict();

/** An admin asking a seller for temporary access. */
export const delegatedAccessRequestSchema = z
  .object({
    sellerProfileId: z.string().uuid(),
    assistanceRequestId: z.string().uuid().optional(),
    permissions: z
      .array(delegatedPermissionSchema)
      .min(1, "Ask for at least one permission.")
      .max(8),
    reason: z
      .string()
      .trim()
      .min(10, "Tell the seller why you need access.")
      .max(500),
    /** Capped so a grant cannot be left open indefinitely. */
    hours: z.number().int().min(1).max(72),
  })
  .strict();

/**
 * A seller approving a request.
 *
 * The seller chooses which of the requested permissions to grant; the server
 * intersects this with the requested set, so approval can narrow access but
 * never widen it.
 */
export const delegatedAccessApprovalSchema = z
  .object({
    permissions: z
      .array(delegatedPermissionSchema)
      .min(1, "Grant at least one permission, or decline instead.")
      .max(8),
    hours: z.number().int().min(1).max(72).optional(),
  })
  .strict();

export type DelegatedAccessRequestInput = z.infer<
  typeof delegatedAccessRequestSchema
>;
export type DelegatedAccessApprovalInput = z.infer<
  typeof delegatedAccessApprovalSchema
>;
