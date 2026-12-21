import { z } from "zod";

export const registrationSchema = z
  .object({
    email: z.string().trim().email().max(254),
    phone: z.string().trim().min(8).max(24),
    password: z.string().min(12).max(128),
    firstName: z.string().trim().min(1).max(80).optional(),
    lastName: z.string().trim().min(1).max(80).optional(),
  })
  .strict();

export const loginSchema = z
  .object({
    identifier: z.string().trim().min(3).max(254),
    password: z.string().min(1).max(128),
  })
  .strict();

export const verificationSchema = z
  .object({
    contact: z.string().trim().min(3).max(254),
    code: z.string().trim().min(6).max(128),
  })
  .strict();

export const identifierSchema = z
  .object({ identifier: z.string().trim().min(3).max(254) })
  .strict();

export const passwordResetSchema = z
  .object({
    identifier: z.string().trim().min(3).max(254),
    code: z.string().trim().min(6).max(128),
    password: z.string().min(12).max(128),
  })
  .strict();

export const contactInputSchema = z
  .object({
    type: z.enum(["EMAIL", "PHONE"]),
    value: z.string().trim().min(3).max(254),
  })
  .strict();

export const profileUpdateSchema = z
  .object({
    firstName: z.string().trim().min(1).max(80).optional(),
    lastName: z.string().trim().min(1).max(80).optional(),
    profileImageUrl: z.string().url().max(2048).nullable().optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one profile field",
  );

export const addressInputSchema = z
  .object({
    fullName: z.string().trim().min(1).max(160),
    phone: z.string().trim().min(8).max(24),
    label: z.string().trim().max(80).optional(),
    line1: z.string().trim().min(1).max(255),
    line2: z.string().trim().max(255).optional(),
    city: z.string().trim().min(1).max(120),
    province: z.string().trim().min(1).max(120),
    postalCode: z.string().trim().min(1).max(24),
    country: z.string().trim().min(2).max(100).default("Pakistan"),
    deliveryInstructions: z.string().trim().max(1000).optional(),
    isDefault: z.boolean().optional(),
  })
  .strict();

export const addressUpdateSchema = addressInputSchema
  .omit({ isDefault: true })
  .partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one address field",
  );

const storeSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(50)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const storeBioSchema = z.string().trim().max(2000).nullable();
const storeEmailSchema = z.string().trim().email().max(254).nullable();
const storePhoneSchema = z.string().trim().min(8).max(24).nullable();
const storeColorSchema = z.string().regex(/^#[\da-fA-F]{6}$/);
const storeThemeSchema = z.enum(["MINIMAL", "CLASSIC", "BOLD"]);
const instagramUsernameSchema = z
  .string()
  .trim()
  .regex(/^@?[A-Za-z0-9._]{1,30}$/)
  .transform((value) => value.replace(/^@/, ""))
  .nullable();

export const sellerOnboardingSchema = z
  .object({
    storeName: z.string().trim().min(2).max(120),
    slug: storeSlugSchema,
    bio: storeBioSchema.optional(),
    contactEmail: storeEmailSchema.optional(),
    contactPhone: storePhoneSchema.optional(),
    primaryColor: storeColorSchema.optional(),
    secondaryColor: storeColorSchema.optional(),
    theme: storeThemeSchema.optional(),
    instagramUsername: instagramUsernameSchema.optional(),
  })
  .strict();

export const storeSettingsSchema = z
  .object({
    storeName: z.string().trim().min(2).max(120).optional(),
    slug: storeSlugSchema.optional(),
    bio: storeBioSchema.optional(),
    contactEmail: storeEmailSchema.optional(),
    contactPhone: storePhoneSchema.optional(),
    primaryColor: storeColorSchema.optional(),
    secondaryColor: storeColorSchema.optional(),
    theme: storeThemeSchema.optional(),
    instagramUsername: instagramUsernameSchema.optional(),
    status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Provide store settings");

export type RegistrationInput = z.infer<typeof registrationSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type VerificationInput = z.infer<typeof verificationSchema>;
export type IdentifierInput = z.infer<typeof identifierSchema>;
export type PasswordResetInput = z.infer<typeof passwordResetSchema>;
export type ContactInput = z.infer<typeof contactInputSchema>;
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
export type AddressInput = z.infer<typeof addressInputSchema>;
export type AddressUpdateInput = z.infer<typeof addressUpdateSchema>;
export type SellerOnboardingInput = z.infer<typeof sellerOnboardingSchema>;
export type StoreSettingsInput = z.infer<typeof storeSettingsSchema>;

/*
 * Commerce, storefront and catalogue schemas are NOT re-exported here.
 *
 * This file is loaded as TypeScript at runtime by the API (Node strips the
 * types), and under that loader an extensionless relative re-export does not
 * resolve. Import those modules by subpath instead:
 *
 *   @marketplace/validation/commerce
 *   @marketplace/validation/storefront
 *   @marketplace/validation/catalogue
 */
