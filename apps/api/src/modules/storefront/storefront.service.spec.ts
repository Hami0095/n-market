import { ForbiddenException } from "@nestjs/common";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { defaultConfig } from "./storefront.defaults";
import { StorefrontService } from "./storefront.service";

/**
 * Storefront configuration.
 *
 * The behaviour worth protecting is the separation between what a seller is
 * editing and what a customer can see: a draft must never leak into a public
 * page, and publishing must copy configuration only — never commerce data.
 */

const config = defaultConfig("Sana Threadworks");

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: "config-id",
    storeId: "store-id",
    draftTheme: config.theme,
    draftHomepage: config.homepage,
    publishedTheme: null,
    publishedHomepage: null,
    publishedAt: null,
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
    updatedAt: new Date("2026-12-01T00:00:00.000Z"),
    ...overrides,
  };
}

describe("StorefrontService", () => {
  it("reports no published storefront until the seller publishes", async () => {
    const prisma = {
      storefrontConfig: { findUnique: jest.fn().mockResolvedValue(row()) },
      store: {
        findUnique: jest.fn().mockResolvedValue({ name: "Sana Threadworks" }),
      },
    } as unknown as PrismaService;

    const state = await new StorefrontService(prisma).getState("store-id");

    expect(state.published).toBeNull();
    expect(state.hasUnpublishedChanges).toBe(true);
  });

  it("does not serve the draft publicly", async () => {
    const draftOnly = row({
      draftTheme: { ...config.theme, preset: "STREETWEAR_BOLD" },
    });
    const prisma = {
      storefrontConfig: { findUnique: jest.fn().mockResolvedValue(draftOnly) },
    } as unknown as PrismaService;

    await expect(
      new StorefrontService(prisma).getPublished("store-id"),
    ).resolves.toBeNull();
  });

  it("writes only configuration when publishing", async () => {
    const update = jest.fn().mockResolvedValue(row());
    const prisma = {
      storefrontConfig: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce(row())
          .mockResolvedValue(
            row({
              publishedTheme: config.theme,
              publishedHomepage: config.homepage,
              publishedAt: new Date(),
            }),
          ),
        update,
      },
      store: {
        findUnique: jest.fn().mockResolvedValue({ name: "Sana Threadworks" }),
      },
    } as unknown as PrismaService;

    await new StorefrontService(prisma).publish("store-id");

    const written = update.mock.calls[0]?.[0]?.data ?? {};
    expect(Object.keys(written).sort()).toEqual([
      "publishedAt",
      "publishedHomepage",
      "publishedTheme",
    ]);
  });

  it("refuses to discard a draft when nothing has been published", async () => {
    const prisma = {
      storefrontConfig: { findUnique: jest.fn().mockResolvedValue(row()) },
    } as unknown as PrismaService;

    await expect(
      new StorefrontService(prisma).discardDraft("store-id"),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("falls back to defaults rather than rendering invalid stored config", async () => {
    const prisma = {
      storefrontConfig: {
        findUnique: jest.fn().mockResolvedValue(
          row({
            // What a hand-edited row, or an older schema, might leave behind.
            draftTheme: { preset: "NOT_A_PRESET", colors: "red" },
            draftHomepage: { sections: "everything" },
          }),
        ),
      },
      store: {
        findUnique: jest.fn().mockResolvedValue({ name: "Sana Threadworks" }),
      },
    } as unknown as PrismaService;

    const state = await new StorefrontService(prisma).getState("store-id");

    expect(state.draft.theme.preset).toBe(config.theme.preset);
    expect(state.draft.homepage.sections.length).toBeGreaterThan(0);
  });

  it("does not serve a storefront for a store that is not active", async () => {
    const prisma = {
      store: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: "store-id", active: false }),
      },
      storefrontConfig: { findUnique: jest.fn() },
    } as unknown as PrismaService;

    await expect(
      new StorefrontService(prisma).getPublishedBySlug("sanathreadworks"),
    ).resolves.toBeNull();
  });
});
