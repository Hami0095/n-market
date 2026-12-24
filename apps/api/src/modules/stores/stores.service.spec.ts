import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { StoresService } from "./stores.service";

describe("StoresService", () => {
  it("returns the shop's contact details but never the seller id", async () => {
    const prisma = {
      store: {
        findUnique: jest.fn().mockResolvedValue({
          id: "store-1",
          name: "Market Store",
          slug: "market-store",
          bio: "A public description",
          logoUrl: null,
          primaryColor: "#171717",
          secondaryColor: "#f5f1eb",
          theme: "MINIMAL",
          instagramUsername: "market",
          active: true,
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          contactEmail: "orders@example.test",
          contactPhone: "+923001234567",
          // On the row because the service reads the whole store. This one must
          // not come back out: it links the shop to the user behind it.
          sellerId: "private-seller-id",
          products: [
            {
              categoryId: "cat-1",
              category: { id: "cat-1", name: "Shawls", slug: "shawls" },
            },
            {
              categoryId: "cat-1",
              category: { id: "cat-1", name: "Shawls", slug: "shawls" },
            },
          ],
          _count: { products: 2 },
        }),
      },
    } as unknown as PrismaService;
    const service = new StoresService(prisma);

    const result = await service.getPublicStore("MARKET-STORE");

    expect(prisma.store.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { slug: "market-store" } }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        name: "Market Store",
        username: "market-store",
        productCount: 2,
      }),
    );

    // Categories are counted from the seller's own active products, not from a
    // fixed list, so a shop with two shawls reports one category holding two.
    expect(result?.categories).toEqual([
      expect.objectContaining({ slug: "shawls", productCount: 2 }),
    ]);

    // The shop's contact is published on purpose — the storefront offers it
    // as tel: and mailto: links so a buyer can ask before ordering.
    expect(result?.contactEmail).toBe("orders@example.test");
    expect(result?.contactPhone).toBe("+923001234567");

    // The account behind the shop is not part of the public payload.
    expect(result).not.toHaveProperty("sellerId");
  });

  it("treats a deactivated store as absent", async () => {
    const prisma = {
      store: {
        findUnique: jest.fn().mockResolvedValue({
          id: "store-2",
          slug: "closed-store",
          active: false,
          products: [],
          _count: { products: 0 },
        }),
      },
    } as unknown as PrismaService;

    const result = await new StoresService(prisma).getPublicStore(
      "closed-store",
    );

    expect(result).toBeNull();
  });
});

/**
 * What a buyer sees of an imported Instagram profile.
 *
 * The seller's opt-in is the gate, and it is checked per field. The store's own
 * name, bio and logo come back unchanged either way — the imported values ride
 * alongside them, so turning a switch off restores the seller's own writing
 * with no data to put back.
 */
describe("StoresService — imported Instagram profile", () => {
  function storeRow(instagramProfile: unknown) {
    return {
      id: "store-1",
      name: "Market Store",
      slug: "market-store",
      bio: "The seller's own description",
      logoUrl: "https://api.local/uploads/logo.jpg",
      coverImageUrl: null,
      primaryColor: "#171717",
      secondaryColor: "#f5f1eb",
      theme: "MINIMAL",
      instagramUsername: "market",
      active: true,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      contactEmail: null,
      contactPhone: null,
      sellerId: "private-seller-id",
      products: [],
      _count: { products: 0 },
      instagramProfile,
    };
  }

  function serviceFor(instagramProfile: unknown) {
    const prisma = {
      store: {
        findUnique: jest.fn().mockResolvedValue(storeRow(instagramProfile)),
      },
    } as unknown as PrismaService;
    return new StoresService(prisma);
  }

  it("publishes nothing when the seller has opted into nothing", async () => {
    const service = serviceFor({
      username: "market",
      biography: "Instagram's words",
      pictureUrl: "https://api.local/uploads/ig.jpg",
      useBiography: false,
      usePicture: false,
    });

    const result = await service.getPublicStore("market-store");

    expect(result?.instagramProfile).toBeNull();
    // And the seller's own branding is untouched.
    expect(result?.bio).toBe("The seller's own description");
    expect(result?.logoUrl).toBe("https://api.local/uploads/logo.jpg");
  });

  it("publishes only the field that was opted into", async () => {
    const service = serviceFor({
      username: "market",
      biography: "Instagram's words",
      pictureUrl: "https://api.local/uploads/ig.jpg",
      useBiography: true,
      usePicture: false,
    });

    const result = await service.getPublicStore("market-store");

    expect(result?.instagramProfile).toEqual({
      username: "market",
      biography: "Instagram's words",
      pictureUrl: null,
    });
    expect(result?.bio).toBe("The seller's own description");
  });

  it("publishes nothing for a field switched on that Instagram never gave", async () => {
    const service = serviceFor({
      username: "market",
      biography: null,
      pictureUrl: null,
      useBiography: true,
      usePicture: true,
    });

    const result = await service.getPublicStore("market-store");

    expect(result?.instagramProfile).toBeNull();
  });

  it("never publishes follower counts or the Instagram display name", async () => {
    const service = serviceFor({
      username: "market",
      biography: "Instagram's words",
      pictureUrl: "https://api.local/uploads/ig.jpg",
      useBiography: true,
      usePicture: true,
    });

    const result = await service.getPublicStore("market-store");

    expect(Object.keys(result?.instagramProfile ?? {}).sort()).toEqual([
      "biography",
      "pictureUrl",
      "username",
    ]);
  });

  it("publishes nothing when the seller has imported no profile", async () => {
    const service = serviceFor(null);

    const result = await service.getPublicStore("market-store");

    expect(result?.instagramProfile).toBeNull();
  });
});
