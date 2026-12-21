import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { StoresService } from "./stores.service";

describe("StoresService", () => {
  it("returns public storefront fields without seller contact details", async () => {
    const prisma = {
      store: {
        findUnique: jest.fn().mockResolvedValue({
          name: "Market Store",
          slug: "market-store",
          bio: "A public description",
          logoUrl: null,
          primaryColor: "#171717",
          secondaryColor: "#f5f1eb",
          theme: "MINIMAL",
          instagramUsername: "market",
          active: true,
          contactEmail: "private@example.test",
          contactPhone: "+923001234567",
          sellerId: "private-seller-id",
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
        slug: "market-store",
        products: [],
      }),
    );
    expect(result).not.toHaveProperty("contactEmail");
    expect(result).not.toHaveProperty("contactPhone");
    expect(result).not.toHaveProperty("sellerId");
  });
});
