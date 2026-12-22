import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { StoresService } from "./stores.service";

describe("StoresService", () => {
  it("returns public storefront fields without seller contact details", async () => {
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
          // Private columns are on the row because the service reads the whole
          // store. The point of this test is that they do not come back out.
          contactEmail: "private@example.test",
          contactPhone: "+923001234567",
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

    // This endpoint takes no authentication. A seller's own email and phone
    // must not leave it, and neither must the id that links the shop to them.
    expect(result?.contactEmail).toBeNull();
    expect(result?.contactPhone).toBeNull();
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
