import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import type { StorefrontService } from "../storefront/storefront.service";
import { OnboardingService } from "./onboarding.service";

/**
 * Resumable onboarding.
 *
 * What matters is that a seller can leave and come back without losing
 * anything, and that optional fields never stop them finishing.
 */

const storefront = {
  getState: jest.fn().mockResolvedValue({ published: null }),
} as unknown as StorefrontService;

describe("OnboardingService", () => {
  it("starts a seller who has no profile at the first step", async () => {
    const prisma = {
      sellerProfile: { findUnique: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;

    const state = await new OnboardingService(prisma, storefront).getState(
      "user-id",
    );

    expect(state.step).toBe("BUSINESS");
    expect(state.storeId).toBeNull();
    expect(state.publishBlockers).toContain(
      "Create your store to get started.",
    );
  });

  it("resumes at the step the seller reached", async () => {
    const prisma = {
      sellerProfile: {
        findUnique: jest.fn().mockResolvedValue({
          id: "profile-id",
          onboarding: {
            step: "CATALOGUE",
            data: { instagramUsername: "sanathreadworks" },
            completedAt: null,
          },
          stores: [
            {
              id: "store-id",
              name: "Sana Threadworks",
              slug: "sanathreadworks",
              bio: null,
              logoUrl: null,
            },
          ],
        }),
      },
      store: {
        findFirst: jest.fn().mockResolvedValue({
          id: "store-id",
          name: "Sana Threadworks",
          slug: "sanathreadworks",
          products: [{ id: "product-id" }],
        }),
      },
    } as unknown as PrismaService;

    const state = await new OnboardingService(prisma, storefront).getState(
      "user-id",
    );

    expect(state.step).toBe("CATALOGUE");
    expect(state.business.instagramUsername).toBe("sanathreadworks");
    expect(state.storeId).toBe("store-id");
  });

  it("merges an autosave into what was already answered", async () => {
    const upsert = jest.fn();
    const prisma = {
      sellerProfile: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          id: "profile-id",
          onboarding: { data: { contactPhone: "03001234567" } },
        }),
        findUnique: jest.fn().mockResolvedValue({
          id: "profile-id",
          onboarding: { step: "BRAND", data: {}, completedAt: null },
          stores: [],
        }),
      },
      sellerOnboardingProgress: { upsert },
      store: { findFirst: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;

    await new OnboardingService(prisma, storefront).save("user-id", {
      step: "BRAND",
      business: { storeName: "Sana Threadworks" },
    });

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          // The phone saved earlier survives a later save that omits it.
          data: {
            contactPhone: "03001234567",
            storeName: "Sana Threadworks",
          },
        }),
      }),
    );
  });

  it("asks for a product before publishing, but never for Instagram", async () => {
    const prisma = {
      sellerProfile: {
        findUnique: jest.fn().mockResolvedValue({
          id: "profile-id",
          onboarding: { step: "REVIEW", data: {}, completedAt: null },
          stores: [
            {
              id: "store-id",
              name: "Sana Threadworks",
              slug: "sanathreadworks",
              bio: null,
              logoUrl: null,
            },
          ],
        }),
      },
      store: {
        findFirst: jest.fn().mockResolvedValue({
          id: "store-id",
          name: "Sana Threadworks",
          slug: "sanathreadworks",
          products: [],
        }),
      },
    } as unknown as PrismaService;

    const state = await new OnboardingService(prisma, storefront).getState(
      "user-id",
    );

    expect(state.publishBlockers).toEqual([
      "Add at least one product before you publish.",
    ]);
  });
});
