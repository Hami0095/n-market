import { z } from "zod";

/**
 * Commerce input schemas, shared by the frontend forms and the API.
 *
 * The frontend validates with these to give immediate feedback. The server
 * MUST validate with them again — client-side validation is a convenience,
 * never a trust boundary.
 */

/**
 * Pakistani mobile number.
 *
 * Accepts `03XXXXXXXXX`, `+923XXXXXXXXX` and `00923XXXXXXXXX`, with spaces or
 * dashes anywhere, and normalises to the local `03XXXXXXXXX` form.
 */
export const pakistaniPhoneSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/[\s-()]/g, ""))
  .refine(
    (value) => /^(?:0|\+92|0092)3\d{9}$/.test(value),
    "Enter a Pakistani mobile number, for example 0321 4567890.",
  )
  .transform((value) => {
    if (value.startsWith("+92")) return `0${value.slice(3)}`;
    if (value.startsWith("0092")) return `0${value.slice(4)}`;
    return value;
  });

/** Pakistan's provinces and federal territories. */
export const PROVINCES = [
  "Punjab",
  "Sindh",
  "Khyber Pakhtunkhwa",
  "Balochistan",
  "Gilgit-Baltistan",
  "Azad Jammu & Kashmir",
  "Islamabad Capital Territory",
] as const;

export const provinceSchema = z.enum(PROVINCES, {
  errorMap: () => ({ message: "Select a province." }),
});

export const deliveryAddressSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Enter the recipient's full name.")
      .max(120),
    phone: pakistaniPhoneSchema,
    email: z
      .string()
      .trim()
      .email("Enter a valid email address.")
      .max(254)
      .optional()
      .or(z.literal("")),
    addressLine1: z
      .string()
      .trim()
      .min(5, "Enter the house or flat number and street.")
      .max(200),
    addressLine2: z.string().trim().max(200).optional().or(z.literal("")),
    city: z.string().trim().min(2, "Enter your city.").max(80),
    province: provinceSchema,
    postalCode: z
      .string()
      .trim()
      .regex(/^\d{5}$/, "A postal code is five digits.")
      .optional()
      .or(z.literal("")),
    deliveryInstructions: z
      .string()
      .trim()
      .max(500)
      .optional()
      .or(z.literal("")),
  })
  .strict();

export const paymentMethodSchema = z.enum(["ONLINE", "COD"], {
  errorMap: () => ({ message: "Choose how you would like to pay." }),
});

export const checkoutSchema = deliveryAddressSchema
  .extend({ paymentMethod: paymentMethodSchema })
  .strict();

export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type DeliveryAddressInput = z.infer<typeof deliveryAddressSchema>;

/* ---------------- Seller-side schemas ---------------- */

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use a six-digit hex colour, like #C8F169.");

export const storeAppearanceSchema = z
  .object({
    theme: z.enum(["MINIMAL", "VIBRANT", "ARTISAN", "TECH"]),
    primaryColor: hexColorSchema,
    secondaryColor: hexColorSchema,
    font: z.enum(["SANS", "SERIF", "MONO"]),
    layout: z.enum(["STANDARD", "EDITORIAL", "COMPACT"]),
    productGridColumns: z.union([z.literal(2), z.literal(3), z.literal(4)]),
  })
  .strict();

/** Store handle. Becomes the storefront URL, so it is tightly constrained. */
export const storeUsernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Pick at least 3 characters.")
  .max(30, "Keep it under 30 characters.")
  .regex(
    /^[a-z0-9](?:[a-z0-9_]*[a-z0-9])?$/,
    "Use lowercase letters, numbers and underscores only.",
  );

export const storeIdentitySchema = z
  .object({
    name: z.string().trim().min(2, "Enter your store name.").max(80),
    username: storeUsernameSchema,
    bio: z.string().trim().max(500).optional().or(z.literal("")),
  })
  .strict();

export const storeBusinessInfoSchema = z
  .object({
    contactPhone: pakistaniPhoneSchema,
    contactEmail: z
      .string()
      .trim()
      .email("Enter a valid email address.")
      .max(254),
    addressLine1: z.string().trim().min(5).max(200),
    city: z.string().trim().min(2).max(80),
    province: provinceSchema,
    returnsPolicy: z.string().trim().max(2000).optional().or(z.literal("")),
    shippingPolicy: z.string().trim().max(2000).optional().or(z.literal("")),
    exchangePolicy: z.string().trim().max(2000).optional().or(z.literal("")),
  })
  .strict();

/**
 * Product input.
 *
 * Prices are entered in whole rupees and sent as strings, so no precision is
 * lost. The server re-validates and is the only authority on the stored price.
 */
export const productSchema = z
  .object({
    name: z.string().trim().min(3, "Give the product a name.").max(140),
    description: z
      .string()
      .trim()
      .min(20, "Write at least a sentence or two — customers rely on this.")
      .max(5000),
    price: z
      .number({ invalid_type_error: "Enter a price in rupees." })
      .int("Enter a whole number of rupees.")
      .min(1, "Price must be at least PKR 1.")
      .max(10_000_000),
    compareAtPrice: z
      .number()
      .int()
      .min(0)
      .max(10_000_000)
      .nullable()
      .optional(),
    categoryId: z.string().trim().min(1, "Choose a category.").nullable(),
    stockOnHand: z
      .number({ invalid_type_error: "Enter a stock count." })
      .int("Stock must be a whole number.")
      .min(0, "Stock cannot be negative.")
      .max(1_000_000),
    status: z.enum(["DRAFT", "PUBLISHED"]),
  })
  .strict()
  .refine(
    (value) =>
      value.compareAtPrice == null ||
      value.compareAtPrice === 0 ||
      value.compareAtPrice > value.price,
    {
      path: ["compareAtPrice"],
      message: "The original price must be higher than the selling price.",
    },
  );

export type ProductInput = z.infer<typeof productSchema>;

/**
 * Confirmation required before an Instagram-imported draft can be published.
 *
 * An Instagram post never carries reliable pricing or inventory, so these
 * fields are mandatory here even though the import itself created the draft.
 */
export const instagramImportConfirmationSchema = z
  .object({
    productId: z.string().trim().min(1),
    name: z.string().trim().min(3, "Confirm the product title.").max(140),
    description: z
      .string()
      .trim()
      .min(20, "Confirm the description — the caption is rarely enough.")
      .max(5000),
    price: z
      .number({
        invalid_type_error: "Set a price. A post does not contain one.",
      })
      .int()
      .min(1, "Set a price before publishing."),
    stockOnHand: z
      .number({ invalid_type_error: "Set the stock you actually have." })
      .int()
      .min(0),
    variantsConfirmed: z.literal(true, {
      errorMap: () => ({
        message: "Confirm the variants, or state that there are none.",
      }),
    }),
  })
  .strict();

/* ------------------------------------------------------------------ */
/* Seller order fulfilment                                             */
/* ------------------------------------------------------------------ */

/**
 * The stages a seller may ask the server to move one of their orders to.
 *
 * `NEW` is absent: an order arrives new and nothing moves it back there. A
 * return is absent too — it is settled by support, not by the seller who is
 * the one being billed.
 */
export const sellerOrderStageSchema = z.enum(
  [
    "ACCEPTED",
    "PROCESSING",
    "DISPATCHED",
    "DELIVERED",
    "COMPLETED",
    "CANCELLED",
  ],
  {
    errorMap: () => ({ message: "That is not a stage an order can move to." }),
  },
);

export const sellerOrderStatusChangeSchema = z
  .object({
    status: sellerOrderStageSchema,
    /** Required on dispatch, so the buyer has something to track. */
    trackingNumber: z.string().trim().min(1).max(64).optional(),
    courier: z.string().trim().min(1).max(64).optional(),
    reason: z.string().trim().min(1).max(500).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.status === "DISPATCHED" && !value.trackingNumber)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["trackingNumber"],
        message: "Add the tracking number before marking this dispatched.",
      });
    if (value.status === "CANCELLED" && !value.reason)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message: "Say why the order is being cancelled.",
      });
  });

export type SellerOrderStageInput = z.infer<typeof sellerOrderStageSchema>;
export type SellerOrderStatusChangeInput = z.infer<
  typeof sellerOrderStatusChangeSchema
>;
