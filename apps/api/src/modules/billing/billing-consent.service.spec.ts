import { BadRequestException } from "@nestjs/common";
import { BillingConsentKind } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { BillingConsentService } from "./billing-consent.service";
import type { BillingEventsService } from "./billing-events.service";
import type { SellerBillingService } from "./seller-billing.service";

const STORE = "11111111-1111-1111-1111-111111111111";

function fakes(existing: Array<Record<string, unknown>> = []) {
  const rows = [...existing];
  const recorded: Array<Record<string, unknown>> = [];

  const prisma = {
    billingConsent: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: `consent-${rows.length + 1}`, ...data };
        rows.push(row);
        return row;
      },
      findFirst: async ({ where }: { where: Record<string, unknown> }) =>
        rows
          .filter(
            (row) =>
              row.kind === where.kind &&
              (where.withdrawnAt === null ? row.withdrawnAt == null : true),
          )
          .sort(
            (a, b) =>
              (b.acceptedAt as Date).getTime() -
              (a.acceptedAt as Date).getTime(),
          )[0] ?? null,
      findMany: async () => rows,
      update: async ({ data }: { data: Record<string, unknown> }) => {
        Object.assign(rows[rows.length - 1], data);
        return rows[rows.length - 1];
      },
    },
  };

  return {
    service: new BillingConsentService(
      prisma as unknown as PrismaService,
      {
        ensureProfile: async () => ({ id: "profile-1", storeId: STORE }),
      } as unknown as SellerBillingService,
      {
        record: async (input: Record<string, unknown>) => {
          recorded.push(input);
          return null;
        },
      } as unknown as BillingEventsService,
    ),
    rows,
    recorded,
  };
}

const consent = (over: Record<string, unknown> = {}) => ({
  id: "consent-1",
  kind: BillingConsentKind.FEE_SCHEDULE,
  documentVersion: "2026-01",
  acceptedAt: new Date("2026-01-01T00:00:00.000Z"),
  withdrawnAt: null,
  ...over,
});

describe("BillingConsentService.accept", () => {
  it("records what was agreed and which version", async () => {
    const { service, rows } = fakes();

    await service.accept({
      storeId: STORE,
      kind: BillingConsentKind.FEE_SCHEDULE,
      documentVersion: "2026-12",
    });

    expect(rows[0]).toMatchObject({
      kind: BillingConsentKind.FEE_SCHEDULE,
      documentVersion: "2026-12",
    });
  });

  it("refuses consent that names no document version", async () => {
    // "The seller agreed to the fee schedule" is worthless if nobody can
    // produce the schedule they agreed to.
    const { service } = fakes();

    await expect(
      service.accept({
        storeId: STORE,
        kind: BillingConsentKind.FEE_SCHEDULE,
        documentVersion: "  ",
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it("adds a new row rather than editing the old agreement", async () => {
    const { service, rows } = fakes([consent()]);

    await service.accept({
      storeId: STORE,
      kind: BillingConsentKind.FEE_SCHEDULE,
      documentVersion: "2026-12",
    });

    expect(rows).toHaveLength(2);
    expect(rows[0].documentVersion).toBe("2026-01");
  });
});

describe("BillingConsentService.hasAccepted", () => {
  it("is false for a version the seller never saw", async () => {
    // An agreement to last year's fee schedule is not an agreement to this
    // year's, and treating it as one charges on terms nobody accepted.
    const { service } = fakes([consent({ documentVersion: "2026-01" })]);

    expect(
      await service.hasAccepted(
        STORE,
        BillingConsentKind.FEE_SCHEDULE,
        "2026-12",
      ),
    ).toBe(false);
  });

  it("is true for the version that was agreed", async () => {
    const { service } = fakes([consent({ documentVersion: "2026-01" })]);

    expect(
      await service.hasAccepted(
        STORE,
        BillingConsentKind.FEE_SCHEDULE,
        "2026-01",
      ),
    ).toBe(true);
  });

  it("is false once consent is withdrawn", async () => {
    const { service } = fakes([consent()]);

    await service.withdraw({
      storeId: STORE,
      kind: BillingConsentKind.FEE_SCHEDULE,
    });

    expect(
      await service.hasAccepted(
        STORE,
        BillingConsentKind.FEE_SCHEDULE,
        "2026-01",
      ),
    ).toBe(false);
  });

  it("is false when nothing was ever agreed", async () => {
    const { service } = fakes();
    expect(
      await service.hasAccepted(
        STORE,
        BillingConsentKind.RECURRING_CHARGE,
        "2026-01",
      ),
    ).toBe(false);
  });
});

describe("BillingConsentService.withdraw", () => {
  it("keeps the record and marks it withdrawn", async () => {
    const { service, rows } = fakes([consent()]);

    await service.withdraw({
      storeId: STORE,
      kind: BillingConsentKind.FEE_SCHEDULE,
    });

    expect(rows).toHaveLength(1);
    expect(rows[0].withdrawnAt).toBeInstanceOf(Date);
  });

  it("does nothing when there is nothing to withdraw", async () => {
    const { service, recorded } = fakes();

    expect(
      await service.withdraw({
        storeId: STORE,
        kind: BillingConsentKind.FEE_SCHEDULE,
      }),
    ).toBeNull();
    expect(recorded).toHaveLength(0);
  });
});
