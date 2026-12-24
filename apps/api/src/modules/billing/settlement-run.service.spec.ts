import { BadRequestException } from "@nestjs/common";
import { SellerBillingStatus, SettlementRunStatus } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import type { BillingEventsService } from "./billing-events.service";
import type { SellerInvoicesService } from "./seller-invoices.service";
import { SettlementRunService } from "./settlement-run.service";

const minor = (value: bigint | number | null | undefined): string =>
  String(value);

// 2026-12-24 is a Thursday; the last complete Monday week is the 14th to 21st.
const NOW = new Date("2026-12-24T03:00:00.000Z");
const PERIOD = {
  start: new Date("2026-12-14T00:00:00.000Z"),
  end: new Date("2026-12-21T00:00:00.000Z"),
};

type StoreSpec = {
  storeId: string;
  /** What the week's own lines come to. Zero means a week with no deliveries. */
  subtotalMinor?: bigint;
  status?: SellerBillingStatus;
  currency?: string;
  /** Set to make drafting this store blow up. */
  failsWith?: string;
};

type Options = {
  stores?: StoreSpec[];
  settlement?: Record<string, unknown> | null;
};

function fakes(options: Options = {}) {
  const stores = (options.stores ?? []).map((spec) => ({
    subtotalMinor: 20_300n,
    status: SellerBillingStatus.ACTIVE,
    currency: "PKR",
    ...spec,
  }));

  const settlements: Array<Record<string, unknown>> = options.settlement
    ? [options.settlement]
    : [];
  const invoiceUpdates: Array<Record<string, unknown>> = [];
  const issued: string[] = [];
  let nextId = 0;

  const prisma = {
    settlement: {
      findUnique: async () => settlements[0] ?? null,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = {
          id: `settlement-${++nextId}`,
          status: SettlementRunStatus.RUNNING,
          ...data,
        };
        settlements.push(row);
        return row;
      },
      update: async ({ data }: { data: Record<string, unknown> }) => {
        Object.assign(settlements[0], data);
        return settlements[0];
      },
      findMany: async () => settlements,
    },
    sellerBillingProfile: {
      findMany: async ({ where }: { where: Record<string, unknown> }) =>
        stores
          .filter(
            (store) =>
              store.status === where.status &&
              store.currency === where.currency,
          )
          .map((store) => ({ storeId: store.storeId })),
    },
    sellerInvoice: {
      update: async ({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) => {
        invoiceUpdates.push({ ...where, ...data });
        return {};
      },
    },
  };

  const invoices = {
    draft: async ({ storeId }: { storeId: string }) => {
      const store = stores.find((candidate) => candidate.storeId === storeId);
      if (store?.failsWith) throw new Error(store.failsWith);
      return {
        id: `invoice-${storeId}`,
        number: `INV-${storeId}`,
        subtotalMinor: store?.subtotalMinor ?? 0n,
        lines: store?.subtotalMinor === 0n ? [] : [{ amountMinor: 1n }],
      };
    },
    issue: async ({ invoiceId }: { invoiceId: string }) => {
      issued.push(invoiceId);
      const storeId = invoiceId.replace("invoice-", "");
      const store = stores.find((candidate) => candidate.storeId === storeId);
      return {
        id: invoiceId,
        number: `INV-${storeId}`,
        subtotalMinor: store?.subtotalMinor ?? 0n,
      };
    },
  };

  /**
   * The audit trail. Collected so a test can assert that something was
   * recorded, rather than only that it was not.
   */
  const recorded: Array<Record<string, unknown>> = [];
  const events = {
    record: async (input: Record<string, unknown>) => {
      recorded.push(input);
      return null;
    },
  };

  return {
    service: new SettlementRunService(
      prisma as unknown as PrismaService,
      invoices as unknown as SellerInvoicesService,
      events as unknown as BillingEventsService,
    ),
    recorded,
    settlements,
    invoiceUpdates,
    issued,
  };
}

describe("SettlementRunService.runWeek", () => {
  it("bills every active seller for the completed week", async () => {
    const { service, issued } = fakes({
      stores: [{ storeId: "store-a" }, { storeId: "store-b" }],
    });

    const result = await service.runWeek({ now: NOW });

    expect(issued).toEqual(["invoice-store-a", "invoice-store-b"]);
    expect(result.settlement.storeCount).toBe(2);
    expect(result.settlement.invoiceCount).toBe(2);
  });

  it("defaults to the last complete week", async () => {
    const { service, settlements } = fakes({ stores: [{ storeId: "a" }] });

    await service.runWeek({ now: NOW });

    expect(settlements[0].periodStart).toEqual(PERIOD.start);
    expect(settlements[0].periodEnd).toEqual(PERIOD.end);
  });

  it("refuses a week that has not finished", async () => {
    // Billing a week still running states something still changing.
    const { service } = fakes();
    await expect(
      service.runWeek({
        now: NOW,
        period: {
          start: new Date("2026-12-21T00:00:00.000Z"),
          end: new Date("2026-12-28T00:00:00.000Z"),
        },
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it("sums what it billed for the period itself, not the running totals", async () => {
    // Summing totals, which carry earlier weeks, would make the run look as
    // though it had billed arrears all over again.
    const { service } = fakes({
      stores: [
        { storeId: "a", subtotalMinor: 20_300n },
        { storeId: "b", subtotalMinor: 10_100n },
      ],
    });

    const result = await service.runWeek({ now: NOW });
    expect(minor(result.settlement.billedMinor)).toBe("30400");
  });

  it("does not issue an invoice to a seller who delivered nothing", async () => {
    // Sending somebody a statement for nothing is noise.
    const { service, issued } = fakes({
      stores: [{ storeId: "quiet", subtotalMinor: 0n }],
    });

    const result = await service.runWeek({ now: NOW });

    expect(issued).toHaveLength(0);
    expect(result.settlement.storeCount).toBe(1);
    expect(result.settlement.invoiceCount).toBe(0);
  });

  it("leaves a suspended seller out of the run", async () => {
    const { service, issued } = fakes({
      stores: [
        { storeId: "active" },
        { storeId: "suspended", status: SellerBillingStatus.SUSPENDED },
      ],
    });

    await service.runWeek({ now: NOW });
    expect(issued).toEqual(["invoice-active"]);
  });

  it("leaves a seller billed in another currency out of the run", async () => {
    const { service, issued } = fakes({
      stores: [{ storeId: "pkr" }, { storeId: "usd", currency: "USD" }],
    });

    await service.runWeek({ now: NOW });
    expect(issued).toEqual(["invoice-pkr"]);
  });

  it("carries on past a seller it cannot bill, and names them", async () => {
    // A week abandoned halfway is harder to reason about than a week billed
    // with a listed exception.
    const { service, issued } = fakes({
      stores: [
        { storeId: "fine-1" },
        { storeId: "broken", failsWith: "lines do not add up" },
        { storeId: "fine-2" },
      ],
    });

    const result = await service.runWeek({ now: NOW });

    expect(issued).toEqual(["invoice-fine-1", "invoice-fine-2"]);
    expect(result.failures).toEqual([
      { storeId: "broken", reason: "lines do not add up" },
    ]);
    expect(result.settlement.invoiceCount).toBe(2);
  });

  it("completes even when every seller fails", async () => {
    const { service } = fakes({
      stores: [{ storeId: "broken", failsWith: "no" }],
    });

    const result = await service.runWeek({ now: NOW });

    expect(result.settlement.status).toBe(SettlementRunStatus.COMPLETED);
    expect(result.failures).toHaveLength(1);
    expect(minor(result.settlement.billedMinor)).toBe("0");
  });

  it("records which run produced each invoice", async () => {
    const { service, invoiceUpdates } = fakes({ stores: [{ storeId: "a" }] });

    const result = await service.runWeek({ now: NOW });

    expect(invoiceUpdates).toEqual([
      { id: "invoice-a", settlementId: result.settlement.id },
    ]);
  });

  it("returns a completed run rather than billing the week again", async () => {
    // The retried job and the first one are the same instruction.
    const { service, issued } = fakes({
      stores: [{ storeId: "a" }],
      settlement: {
        id: "settlement-done",
        status: SettlementRunStatus.COMPLETED,
        periodStart: PERIOD.start,
        periodEnd: PERIOD.end,
        invoiceCount: 1,
      },
    });

    const result = await service.runWeek({ now: NOW });

    expect(result.settlement.id).toBe("settlement-done");
    expect(issued).toHaveLength(0);
  });

  it("resumes a run that was left running", async () => {
    // A process killed mid-run leaves a RUNNING row; the week still needs
    // billing, and the invoices already issued are found rather than doubled
    // because drafting is keyed on (store, period).
    const { service, issued } = fakes({
      stores: [{ storeId: "a" }],
      settlement: {
        id: "settlement-stuck",
        status: SettlementRunStatus.RUNNING,
        periodStart: PERIOD.start,
        periodEnd: PERIOD.end,
      },
    });

    const result = await service.runWeek({ now: NOW });

    expect(result.settlement.id).toBe("settlement-stuck");
    expect(result.settlement.status).toBe(SettlementRunStatus.COMPLETED);
    expect(issued).toEqual(["invoice-a"]);
  });

  it("marks a run completed with the time it finished", async () => {
    const { service } = fakes({ stores: [{ storeId: "a" }] });
    const result = await service.runWeek({ now: NOW });

    expect(result.settlement.status).toBe(SettlementRunStatus.COMPLETED);
    expect(result.settlement.completedAt).toBeInstanceOf(Date);
  });
});

describe("SettlementRunService.markFailed", () => {
  it("refuses to mark a run failed without a reason", async () => {
    // "Failed" with no reason is the first question nobody can answer.
    const { service } = fakes({
      settlement: { id: "settlement-1", status: SettlementRunStatus.RUNNING },
    });

    await expect(service.markFailed("settlement-1", "  ")).rejects.toThrow(
      BadRequestException,
    );
  });

  it("records the reason it failed", async () => {
    const { service, settlements } = fakes({
      settlement: { id: "settlement-1", status: SettlementRunStatus.RUNNING },
    });

    await service.markFailed("settlement-1", "The database went away");

    expect(settlements[0]).toMatchObject({
      status: SettlementRunStatus.FAILED,
      failureReason: "The database went away",
    });
  });
});
