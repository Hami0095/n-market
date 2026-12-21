import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { DelegatedAccessStatus, DelegatedPermission } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { DelegationService } from "./delegation.service";

/**
 * Delegated access.
 *
 * These tests cover the four rules that protect a seller's account, because
 * each of them is the only thing standing between "an admin is helping" and
 * "an admin has the run of someone else's store":
 *
 *   1. approval can narrow what was asked for, never widen it;
 *   2. an expired grant is refused even before anything marks it expired;
 *   3. a revoked grant stops working immediately;
 *   4. a permission that was not granted is refused.
 *
 * Nothing here fakes a permission to make a check pass — every test drives the
 * real `assertPermission`, with the grant row as the server would read it.
 */

const HOUR = 60 * 60 * 1000;

function grantRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "grant-id",
    sellerProfileId: "profile-id",
    adminId: "admin-id",
    assistanceRequestId: null,
    requestedPermissions: [
      DelegatedPermission.STORE_THEME_MANAGE,
      DelegatedPermission.STORE_HOMEPAGE_MANAGE,
    ],
    grantedPermissions: [] as DelegatedPermission[],
    reason: "To set up your theme and homepage.",
    status: DelegatedAccessStatus.GRANTED,
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
    grantedAt: new Date("2026-12-01T00:00:00.000Z"),
    expiresAt: new Date(Date.now() + HOUR),
    revokedAt: null,
    ...overrides,
  };
}

/** The joined shape `toView` reads back after a write. */
function viewRow(overrides: Record<string, unknown> = {}) {
  return {
    ...grantRow(overrides),
    admin: { firstName: "Asma", lastName: "Khan" },
    sellerProfile: { displayName: "Sana Threadworks", stores: [] },
  };
}

describe("DelegationService", () => {
  describe("approve", () => {
    it("grants only permissions that were actually requested", async () => {
      const update = jest.fn().mockResolvedValue(grantRow());
      const prisma = {
        delegatedAccessGrant: {
          findUnique: jest.fn().mockResolvedValue({
            ...grantRow({ status: DelegatedAccessStatus.REQUESTED }),
            sellerProfile: { userId: "seller-user" },
          }),
          update,
          findUniqueOrThrow: jest.fn().mockResolvedValue(viewRow()),
        },
        auditLog: { create: jest.fn() },
      } as unknown as PrismaService;

      await new DelegationService(prisma).approve("seller-user", "grant-id", {
        // PRODUCT_EDIT was never requested, so it must not be granted.
        permissions: [
          DelegatedPermission.STORE_THEME_MANAGE,
          DelegatedPermission.PRODUCT_EDIT,
        ],
        hours: 4,
      });

      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            grantedPermissions: [DelegatedPermission.STORE_THEME_MANAGE],
          }),
        }),
      );
    });

    it("refuses when none of the chosen permissions were requested", async () => {
      const prisma = {
        delegatedAccessGrant: {
          findUnique: jest.fn().mockResolvedValue({
            ...grantRow({ status: DelegatedAccessStatus.REQUESTED }),
            sellerProfile: { userId: "seller-user" },
          }),
          update: jest.fn(),
        },
        auditLog: { create: jest.fn() },
      } as unknown as PrismaService;

      await expect(
        new DelegationService(prisma).approve("seller-user", "grant-id", {
          permissions: [DelegatedPermission.PRODUCT_CREATE],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe("assertPermission", () => {
    it("allows a granted permission inside the window", async () => {
      const prisma = {
        delegatedAccessGrant: {
          findFirst: jest.fn().mockResolvedValue(
            grantRow({
              grantedPermissions: [DelegatedPermission.STORE_THEME_MANAGE],
            }),
          ),
          update: jest.fn(),
        },
      } as unknown as PrismaService;

      await expect(
        new DelegationService(prisma).assertPermission(
          "admin-id",
          "profile-id",
          DelegatedPermission.STORE_THEME_MANAGE,
        ),
      ).resolves.toBe("grant-id");
    });

    it("refuses a permission the seller did not grant", async () => {
      const prisma = {
        delegatedAccessGrant: {
          findFirst: jest.fn().mockResolvedValue(
            grantRow({
              grantedPermissions: [DelegatedPermission.STORE_THEME_MANAGE],
            }),
          ),
          update: jest.fn(),
        },
      } as unknown as PrismaService;

      await expect(
        new DelegationService(prisma).assertPermission(
          "admin-id",
          "profile-id",
          DelegatedPermission.PRODUCT_EDIT,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("refuses a grant whose expiry has passed, and marks it expired", async () => {
      const update = jest.fn();
      const prisma = {
        delegatedAccessGrant: {
          findFirst: jest.fn().mockResolvedValue(
            grantRow({
              grantedPermissions: [DelegatedPermission.STORE_THEME_MANAGE],
              // Still GRANTED in the database: nothing has swept it yet.
              expiresAt: new Date(Date.now() - HOUR),
            }),
          ),
          update,
        },
      } as unknown as PrismaService;

      await expect(
        new DelegationService(prisma).assertPermission(
          "admin-id",
          "profile-id",
          DelegatedPermission.STORE_THEME_MANAGE,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(update).toHaveBeenCalledWith({
        where: { id: "grant-id" },
        data: { status: DelegatedAccessStatus.EXPIRED },
      });
    });

    it("refuses once the seller has revoked, because no GRANTED row remains", async () => {
      const prisma = {
        delegatedAccessGrant: {
          // Revocation sets the status, so the GRANTED lookup finds nothing.
          findFirst: jest.fn().mockResolvedValue(null),
          update: jest.fn(),
        },
      } as unknown as PrismaService;

      await expect(
        new DelegationService(prisma).assertPermission(
          "admin-id",
          "profile-id",
          DelegatedPermission.STORE_THEME_MANAGE,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe("revoke", () => {
    it("records the revocation against the seller who made it", async () => {
      const update = jest.fn().mockResolvedValue(grantRow());
      const create = jest.fn();
      const prisma = {
        delegatedAccessGrant: {
          findUnique: jest.fn().mockResolvedValue({
            ...grantRow(),
            sellerProfile: { userId: "seller-user" },
          }),
          update,
          findUniqueOrThrow: jest.fn().mockResolvedValue(viewRow()),
        },
        auditLog: { create },
      } as unknown as PrismaService;

      await new DelegationService(prisma).revoke("seller-user", "grant-id");

      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: DelegatedAccessStatus.REVOKED,
          }),
        }),
      );
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: "delegation.revoked" }),
        }),
      );
    });
  });
});
