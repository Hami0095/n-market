import { ConflictException, NotFoundException } from "@nestjs/common";
import { Role, StoreTheme, Prisma } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import type { ImageStorageProvider } from "../../infrastructure/providers/image-storage.interface";
import { SellersService } from "./sellers.service";
import type { StorefrontService } from "../storefront/storefront.service";

/** The storefront config a new store gets is covered by its own tests. */
const storefront = {
  initialise: jest.fn().mockResolvedValue(undefined),
} as unknown as StorefrontService;

describe("SellersService", () => {
  const store = {
    id: "store-id",
    name: "Market Store",
    slug: "market-store",
    bio: null,
    contactEmail: null,
    contactPhone: null,
    logoUrl: null,
    primaryColor: "#171717",
    secondaryColor: "#f5f1eb",
    theme: StoreTheme.MINIMAL,
    instagramUsername: null,
    active: true,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  };
  const imageStorage: ImageStorageProvider = {
    upload: jest.fn(),
    getPublicUrl: jest.fn(),
  };

  it("creates a seller profile and store while granting the seller role", async () => {
    const transaction = {
      user: {
        findUnique: jest.fn().mockResolvedValue({ role: [Role.CUSTOMER] }),
        update: jest.fn(),
      },
      sellerProfile: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: "profile-id" }),
      },
      store: { create: jest.fn().mockResolvedValue(store) },
    };
    const prisma = {
      $transaction: jest.fn((callback) => callback(transaction)),
    } as unknown as PrismaService;
    const service = new SellersService(prisma, imageStorage, storefront);

    await expect(
      service.onboard("user-id", {
        storeName: "Market Store",
        slug: "market-store",
      }),
    ).resolves.toMatchObject({ store: { slug: "market-store" } });

    expect(transaction.user.update).toHaveBeenCalledWith({
      where: { id: "user-id" },
      data: { role: [Role.CUSTOMER, Role.SELLER] },
    });
  });

  it("rejects a conflicting store slug", async () => {
    const transaction = {
      user: {
        findUnique: jest.fn().mockResolvedValue({ role: [Role.CUSTOMER] }),
        update: jest.fn(),
      },
      sellerProfile: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: "profile-id" }),
      },
      store: {
        create: jest.fn().mockRejectedValue(
          new Prisma.PrismaClientKnownRequestError("Unique violation", {
            code: "P2002",
            clientVersion: "test",
          }),
        ),
      },
    };
    const prisma = {
      $transaction: jest.fn((callback) => callback(transaction)),
    } as unknown as PrismaService;
    const service = new SellersService(prisma, imageStorage, storefront);

    await expect(
      service.onboard("user-id", {
        storeName: "Market Store",
        slug: "market-store",
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("does not return another user's store when they request an update", async () => {
    const prisma = {
      sellerProfile: {
        findUnique: jest.fn().mockResolvedValue({ stores: [] }),
      },
    } as unknown as PrismaService;
    const service = new SellersService(prisma, imageStorage, storefront);

    await expect(
      service.updateStore("different-user", { storeName: "Changed" }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.sellerProfile.findUnique).toHaveBeenCalledWith({
      where: { userId: "different-user" },
      include: { stores: { orderBy: { createdAt: "asc" }, take: 1 } },
    });
  });
});
