import { NotFoundException } from "@nestjs/common";
import { Prisma, SellerBillingStatus } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { SellerBillingService } from "./seller-billing.service";

const STORE = "11111111-1111-1111-1111-111111111111";

function fakes(options: { storeMissing?: boolean } = {}) {
  const profiles: Array<Record<string, unknown>> = [];
  let nextId = 0;

  const prisma = {
    sellerBillingProfile: {
      findUnique: async ({ where }: { where: Record<string, unknown> }) =>
        profiles.find((p) =>
          where.storeId ? p.storeId === where.storeId : p.id === where.id,
        ) ?? null,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        if (profiles.some((p) => p.storeId === data.storeId))
          throw new Prisma.PrismaClientKnownRequestError(
            "Unique constraint failed",
            {
              code: "P2002",
              clientVersion: "test",
              meta: { target: "seller_billing_profiles_storeId_key" },
            },
          );
        const row = {
          id: `profile-${++nextId}`,
          currency: "PKR",
          settlementWeekday: 1,
          gracePeriodDays: 7,
          creditLimitMinor: 0n,
          netSettlementEnabled: false,
          status: SellerBillingStatus.ACTIVE,
          ...data,
        };
        profiles.push(row);
        return row;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Record<string, unknown>;
      }) => {
        const row = profiles.find((p) => p.id === where.id);
        Object.assign(row as object, data);
        return row;
      },
    },
    store: {
      findUnique: async () =>
        options.storeMissing
          ? null
          : { name: "Desi Casa", contactEmail: "shop@example.test" },
    },
  };

  return {
    service: new SellerBillingService(prisma as unknown as PrismaService),
    profiles,
  };
}

describe("SellerBillingService.ensureProfile", () => {
  it("creates a profile from the store on first use", async () => {
    // A seller who has made a sale has to be billable; refusing because nobody
    // filled in a form would lose the platform its fee.
    const { service } = fakes();
    const profile = await service.ensureProfile(STORE);

    expect(profile.legalName).toBe("Desi Casa");
    expect(profile.billingEmail).toBe("shop@example.test");
  });

  it("defaults conservatively: no limit set, netting off", async () => {
    const { service } = fakes();
    const profile = await service.ensureProfile(STORE);

    expect(profile.creditLimitMinor).toBe(0n);
    expect(profile.netSettlementEnabled).toBe(false);
    expect(profile.gracePeriodDays).toBe(7);
    expect(profile.settlementWeekday).toBe(1);
    expect(profile.status).toBe(SellerBillingStatus.ACTIVE);
  });

  it("returns the same profile twice instead of creating a second", async () => {
    const { service, profiles } = fakes();
    const first = await service.ensureProfile(STORE);
    const second = await service.ensureProfile(STORE);

    expect(second.id).toBe(first.id);
    expect(profiles).toHaveLength(1);
  });

  it("re-reads the winner's row when it loses a creation race", async () => {
    const { service, profiles } = fakes();
    const [a, b] = await Promise.all([
      service.ensureProfile(STORE),
      service.ensureProfile(STORE),
    ]);

    expect(a.id).toBe(b.id);
    expect(profiles).toHaveLength(1);
  });

  it("refuses a store that does not exist", async () => {
    const { service } = fakes({ storeMissing: true });
    await expect(service.ensureProfile(STORE)).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe("SellerBillingService.updateTerms", () => {
  it("changes the commercial terms", async () => {
    const { service } = fakes();
    const updated = await service.updateTerms(STORE, {
      creditLimitMinor: 500_000n,
      gracePeriodDays: 14,
      settlementWeekday: 5,
    });

    expect(updated.creditLimitMinor).toBe(500_000n);
    expect(updated.gracePeriodDays).toBe(14);
    expect(updated.settlementWeekday).toBe(5);
  });

  it("turns netting on only when asked, never by inference", async () => {
    const { service } = fakes();
    expect((await service.ensureProfile(STORE)).netSettlementEnabled).toBe(
      false,
    );
    expect(
      (await service.updateTerms(STORE, { netSettlementEnabled: true }))
        .netSettlementEnabled,
    ).toBe(true);
  });

  it.each([0, 8, 1.5])("refuses the settlement weekday %s", async (weekday) => {
    const { service } = fakes();
    await expect(
      service.updateTerms(STORE, { settlementWeekday: weekday }),
    ).rejects.toThrow(/settlement weekday/);
  });

  it("refuses a negative grace period", async () => {
    // It would make an invoice overdue before it was issued.
    const { service } = fakes();
    await expect(
      service.updateTerms(STORE, { gracePeriodDays: -1 }),
    ).rejects.toThrow(/grace period/);
  });

  it("refuses a negative credit limit", async () => {
    const { service } = fakes();
    await expect(
      service.updateTerms(STORE, { creditLimitMinor: -1n }),
    ).rejects.toThrow(/credit limit/);
  });

  it("creates the profile if the terms are set before anything else", async () => {
    const { service, profiles } = fakes();
    await service.updateTerms(STORE, { gracePeriodDays: 3 });
    expect(profiles).toHaveLength(1);
  });
});
