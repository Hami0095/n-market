import { describe, expect, it } from "vitest";
import {
  checkoutSchema,
  instagramImportConfirmationSchema,
  pakistaniPhoneSchema,
  productSchema,
  storeUsernameSchema,
} from "../commerce";

describe("pakistaniPhoneSchema", () => {
  it("accepts the forms customers actually type and normalises them", () => {
    for (const input of [
      "03214567890",
      "0321 4567890",
      "0321-456-7890",
      "+92 321 4567890",
      "00923214567890",
    ]) {
      const result = pakistaniPhoneSchema.safeParse(input);
      expect(result.success, input).toBe(true);
      if (result.success) expect(result.data).toBe("03214567890");
    }
  });

  it("rejects numbers that are not Pakistani mobiles", () => {
    for (const input of ["0421234567", "12345", "+14155550123", ""]) {
      expect(pakistaniPhoneSchema.safeParse(input).success, input).toBe(false);
    }
  });
});

describe("productSchema", () => {
  const base = {
    name: "Block-print lawn kurta",
    description: "Hand block-printed cotton lawn, cut for everyday wear.",
    price: 3450,
    compareAtPrice: null,
    categoryId: "cat_clothing",
    status: "DRAFT" as const,
    stockOnHand: 12,
  };

  it("accepts a well-formed product", () => {
    expect(productSchema.safeParse(base).success).toBe(true);
  });

  it("rejects a compare-at price that is not above the price", () => {
    expect(
      productSchema.safeParse({ ...base, price: 3450, compareAtPrice: 3450 })
        .success,
    ).toBe(false);
  });

  it("rejects fractional rupees", () => {
    expect(productSchema.safeParse({ ...base, price: 3450.5 }).success).toBe(
      false,
    );
  });

  it("rejects a non-positive price", () => {
    expect(productSchema.safeParse({ ...base, price: 0 }).success).toBe(false);
  });
});

describe("instagramImportConfirmationSchema", () => {
  it("will not accept an import until the seller has confirmed the variants", () => {
    const draft = {
      productId: "prd_imported",
      name: "Ajrak cushion cover",
      description: "Hand-blocked ajrak cotton cushion cover.",
      price: 1800,
      stockOnHand: 4,
      variantsConfirmed: false,
    };
    expect(instagramImportConfirmationSchema.safeParse(draft).success).toBe(
      false,
    );
    expect(
      instagramImportConfirmationSchema.safeParse({
        ...draft,
        variantsConfirmed: true,
      }).success,
    ).toBe(true);
  });
});

describe("storeUsernameSchema", () => {
  it("accepts a handle that is safe in a URL", () => {
    expect(storeUsernameSchema.safeParse("sanathreadworks").success).toBe(true);
  });

  it("normalises capitals rather than rejecting them", () => {
    const result = storeUsernameSchema.safeParse("SanaThreads");
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toBe("sanathreads");
  });

  it("rejects handles that would not be safe in a URL", () => {
    for (const input of [
      "sana threads",
      "sana/threads",
      "sana.threads",
      "-sana",
    ]) {
      expect(storeUsernameSchema.safeParse(input).success, input).toBe(false);
    }
  });
});

describe("checkoutSchema", () => {
  it("requires a delivery address and a payment method", () => {
    expect(
      checkoutSchema.safeParse({
        payment: { method: "COD" },
      }).success,
    ).toBe(false);
  });
});
