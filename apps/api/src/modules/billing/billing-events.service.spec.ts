import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import {
  BILLING_EVENT,
  BillingEventsService,
  NOTIFIABLE,
} from "./billing-events.service";

function fakes(options: { createFails?: Error } = {}) {
  const rows: Array<Record<string, unknown>> = [];
  const updates: Array<Record<string, unknown>> = [];

  const prisma = {
    billingEvent: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        if (options.createFails) throw options.createFails;
        const row = { id: `event-${rows.length + 1}`, ...data };
        rows.push(row);
        return row;
      },
      findMany: async ({ where }: { where?: Record<string, unknown> }) =>
        rows.filter((row) =>
          where?.notifiedAt === null ? row.notifiedAt == null : true,
        ),
      updateMany: async (args: Record<string, unknown>) => {
        updates.push(args);
        return { count: 1 };
      },
    },
  };

  return {
    service: new BillingEventsService(prisma as unknown as PrismaService),
    rows,
    updates,
  };
}

describe("BillingEventsService.record", () => {
  it("records what happened", async () => {
    const { service, rows } = fakes();

    await service.record({
      kind: BILLING_EVENT.INVOICE_ISSUED,
      storeId: "store-1",
      payload: { number: "INV-1" },
    });

    expect(rows[0]).toMatchObject({
      kind: "INVOICE_ISSUED",
      storeId: "store-1",
    });
  });

  it("renders a bigint amount as a string", async () => {
    // A money figure is the likeliest thing in one of these payloads, and a
    // bigint does not survive JSON.stringify.
    const { service, rows } = fakes();

    await service.record({
      kind: BILLING_EVENT.PAYMENT_CONFIRMED,
      storeId: "store-1",
      payload: { amountMinor: 20_300n },
    });

    expect(rows[0].payload).toEqual({ amountMinor: "20300" });
  });

  it("renders a date as an ISO string", async () => {
    const { service, rows } = fakes();

    await service.record({
      kind: BILLING_EVENT.INVOICE_ISSUED,
      storeId: "store-1",
      payload: { dueAt: new Date("2026-12-31T00:00:00.000Z") },
    });

    expect(rows[0].payload).toEqual({ dueAt: "2026-12-31T00:00:00.000Z" });
  });

  it("never fails the operation it is describing", async () => {
    // A payment confirmed and not logged is bad. A payment refused because the
    // log was full is worse.
    const { service } = fakes({ createFails: new Error("table is gone") });

    await expect(
      service.record({
        kind: BILLING_EVENT.PAYMENT_CONFIRMED,
        storeId: "store-1",
      }),
    ).resolves.toBeNull();
  });

  it("records a platform-wide event with no store", async () => {
    const { service, rows } = fakes();

    await service.record({
      kind: BILLING_EVENT.SETTLEMENT_RUN_COMPLETED,
      payload: { invoiceCount: 4 },
    });

    expect(rows[0].storeId).toBeNull();
  });
});

describe("BillingEventsService notification queue", () => {
  it("marks nothing when given nothing", async () => {
    // Guards against an updateMany with an empty `in`, which matches by
    // accident in some drivers.
    const { service, updates } = fakes();
    await service.markNotified([]);
    expect(updates).toHaveLength(0);
  });

  it("only marks events that are not already notified", async () => {
    // Re-marking one would rewrite when a seller was told.
    const { service, updates } = fakes();

    await service.markNotified(["event-1"]);

    expect(updates[0]).toMatchObject({
      where: { id: { in: ["event-1"] }, notifiedAt: null },
    });
  });

  it("treats only seller-facing kinds as notifiable", async () => {
    // An audit trail holds plenty of no interest to the person it concerns,
    // and sending all of it trains them to ignore the ones that matter.
    expect(NOTIFIABLE).toContain(BILLING_EVENT.INVOICE_ISSUED);
    expect(NOTIFIABLE).toContain(BILLING_EVENT.PAYMENT_CONFIRMED);
    expect(NOTIFIABLE).not.toContain(BILLING_EVENT.PAYMENT_RECORDED);
    expect(NOTIFIABLE).not.toContain(BILLING_EVENT.SETTLEMENT_RUN_COMPLETED);
  });
});
