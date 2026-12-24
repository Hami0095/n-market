import { BadRequestException } from "@nestjs/common";
import { LedgerDirection, SellerInvoiceStatus } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import type { SellerBillingService } from "./seller-billing.service";
import {
  InvoicingError,
  SellerInvoicesService,
} from "./seller-invoices.service";

/**
 * Jest serialises a failed assertion with JSON.stringify, which throws on a
 * bigint, so amounts are compared as strings.
 */
const minor = (value: bigint | number | undefined): string => String(value);

const STORE = "11111111-1111-1111-1111-111111111111";
// 2026-12-24 is a Thursday; the last complete Monday week is the 14th to 21st.
const NOW = new Date("2026-12-24T03:00:00.000Z");
const PERIOD = {
  start: new Date("2026-12-14T00:00:00.000Z"),
  end: new Date("2026-12-21T00:00:00.000Z"),
};

type Posting = {
  id: string;
  kind?: string;
  description?: string;
  occurredAt?: Date;
  /** Net against the seller's receivable: positive is a charge. */
  amountMinor: bigint;
  sellerOrderId?: string;
  invoicedElsewhere?: boolean;
};

type Options = {
  postings?: Posting[];
  invoice?: Record<string, unknown> | null;
  earlierIssuedTotal?: bigint | null;
  gracePeriodDays?: number;
};

function fakes(options: Options = {}) {
  const postings = options.postings ?? [];
  const invoices: Array<Record<string, unknown>> = options.invoice
    ? [options.invoice]
    : [];
  let lines: Array<Record<string, unknown>> = [];
  let nextId = 0;

  const profile = {
    id: "profile-1",
    storeId: STORE,
    currency: "PKR",
    settlementWeekday: 1,
    gracePeriodDays: options.gracePeriodDays ?? 7,
  };

  const client = {
    sellerInvoice: {
      findUnique: async () => {
        const found = invoices[0];
        return found ? { ...found, lines } : null;
      },
      findUniqueOrThrow: async () => {
        const found = invoices[0];
        if (!found) throw new Error("no such invoice");
        return { ...found, lines, profile };
      },
      findFirst: async () => (invoices[0] ? { ...invoices[0], lines } : null),
      findMany: async () => invoices.map((i) => ({ ...i, lines })),
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: `invoice-${++nextId}`, ...data };
        invoices.push(row);
        return row;
      },
      update: async ({ data }: { data: Record<string, unknown> }) => {
        Object.assign(invoices[0], data);
        return { ...invoices[0], lines };
      },
      aggregate: async () => ({
        _sum: { totalMinor: options.earlierIssuedTotal ?? null },
      }),
    },
    sellerInvoiceLine: {
      deleteMany: async () => {
        lines = [];
        return { count: 0 };
      },
      createMany: async ({
        data,
      }: {
        data: Array<Record<string, unknown>>;
      }) => {
        lines.push(...data);
        return { count: data.length };
      },
    },
    ledgerTransaction: {
      findMany: async ({ where }: { where: Record<string, unknown> }) => {
        const range = (where.occurredAt ?? {}) as { gte?: Date; lt?: Date };
        return postings
          .filter((p) => !p.invoicedElsewhere)
          .filter((p) => {
            const at = p.occurredAt ?? PERIOD.start;
            return (
              (!range.gte || at >= range.gte) && (!range.lt || at < range.lt)
            );
          })
          .map((p) => ({
            id: p.id,
            kind: p.kind ?? "COMMISSION_EARNED",
            description: p.description ?? "Platform fee on a delivered order",
            occurredAt: p.occurredAt ?? PERIOD.start,
            metadata: p.sellerOrderId
              ? { sellerOrderId: p.sellerOrderId }
              : null,
            entries:
              p.amountMinor >= 0n
                ? [
                    {
                      direction: LedgerDirection.DEBIT,
                      amountMinor: p.amountMinor,
                    },
                  ]
                : [
                    {
                      direction: LedgerDirection.CREDIT,
                      amountMinor: -p.amountMinor,
                    },
                  ],
          }));
      },
    },
  };

  const prisma = {
    ...client,
    $transaction: async <T>(work: (tx: unknown) => Promise<T>) => work(client),
  };

  const billing = { ensureProfile: async () => profile };

  return {
    service: new SellerInvoicesService(
      prisma as unknown as PrismaService,
      billing as unknown as SellerBillingService,
    ),
    invoices,
    lines: () => lines,
  };
}

const draftInvoice = (over: Record<string, unknown> = {}) => ({
  id: "invoice-1",
  number: "INV-20261214-11111111",
  storeId: STORE,
  currency: "PKR",
  status: SellerInvoiceStatus.DRAFT,
  periodStart: PERIOD.start,
  periodEnd: PERIOD.end,
  subtotalMinor: 0n,
  carriedForwardMinor: 0n,
  totalMinor: 0n,
  ...over,
});

describe("SellerInvoicesService.draft", () => {
  it("states one line per billable posting in the period", async () => {
    const { service } = fakes({
      postings: [
        { id: "t1", amountMinor: 20_300n, sellerOrderId: "so-1" },
        { id: "t2", amountMinor: 10_100n, sellerOrderId: "so-2" },
      ],
    });

    const invoice = await service.draft({ storeId: STORE, now: NOW });

    expect(invoice.lines).toHaveLength(2);
    expect(minor(invoice.subtotalMinor)).toBe("30400");
    expect(minor(invoice.totalMinor)).toBe("30400");
  });

  it("points every line at the posting it states", async () => {
    // Without that link an invoice is a figure nobody can check.
    const { service, lines } = fakes({
      postings: [{ id: "t1", amountMinor: 20_300n, sellerOrderId: "so-1" }],
    });

    await service.draft({ storeId: STORE, now: NOW });

    expect(lines()[0]).toMatchObject({
      ledgerTransactionId: "t1",
      sellerOrderId: "so-1",
    });
  });

  it("defaults to the last complete week", async () => {
    const { service } = fakes({ postings: [{ id: "t1", amountMinor: 100n }] });
    const invoice = await service.draft({ storeId: STORE, now: NOW });

    expect(invoice.periodStart).toEqual(PERIOD.start);
    expect(invoice.periodEnd).toEqual(PERIOD.end);
  });

  it("refuses a period that has not finished", async () => {
    // Billing a period still running states something that is still changing,
    // and a delivery an hour later would have nowhere to go.
    const { service } = fakes();
    await expect(
      service.draft({
        storeId: STORE,
        now: NOW,
        period: {
          start: new Date("2026-12-21T00:00:00.000Z"),
          end: new Date("2026-12-28T00:00:00.000Z"),
        },
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it("leaves out a posting outside the period", async () => {
    const { service } = fakes({
      postings: [
        { id: "inside", amountMinor: 100n, occurredAt: PERIOD.start },
        {
          id: "after",
          amountMinor: 999n,
          occurredAt: new Date("2026-12-21T00:00:00.000Z"),
        },
      ],
    });

    const invoice = await service.draft({ storeId: STORE, now: NOW });
    expect(invoice.lines).toHaveLength(1);
    expect(minor(invoice.subtotalMinor)).toBe("100");
  });

  it("states a reversal as a negative line, not as a deleted charge", async () => {
    const { service, lines } = fakes({
      postings: [
        { id: "t1", amountMinor: 20_300n },
        {
          id: "t2",
          amountMinor: -20_300n,
          kind: "REVERSAL_COMMISSION_EARNED",
          description: "Platform fee on a delivered order",
        },
      ],
    });

    const invoice = await service.draft({ storeId: STORE, now: NOW });

    expect(invoice.lines).toHaveLength(2);
    expect(minor(invoice.subtotalMinor)).toBe("0");
    expect(lines()[1].description).toMatch(/^Reversed: /);
  });

  it("can state a period that reduces what the seller owes", async () => {
    const { service } = fakes({
      postings: [
        {
          id: "t1",
          amountMinor: -5_000n,
          kind: "REVERSAL_COMMISSION_EARNED",
        },
      ],
    });

    const invoice = await service.draft({ storeId: STORE, now: NOW });
    expect(minor(invoice.subtotalMinor)).toBe("-5000");
  });

  it("skips a posting that nets to nothing against this seller", async () => {
    const { service } = fakes({ postings: [{ id: "t1", amountMinor: 0n }] });
    const invoice = await service.draft({ storeId: STORE, now: NOW });
    expect(invoice.lines).toHaveLength(0);
  });

  it("drafts an empty invoice rather than none for a quiet week", async () => {
    const { service } = fakes({ postings: [] });
    const invoice = await service.draft({ storeId: STORE, now: NOW });

    expect(invoice.lines).toHaveLength(0);
    expect(minor(invoice.totalMinor)).toBe("0");
  });

  it("carries forward what earlier issued invoices still come to", async () => {
    // Unpaid dues are carried, not written off.
    const { service } = fakes({
      postings: [{ id: "t1", amountMinor: 20_300n }],
      earlierIssuedTotal: 45_000n,
    });

    const invoice = await service.draft({ storeId: STORE, now: NOW });

    expect(minor(invoice.subtotalMinor)).toBe("20300");
    expect(minor(invoice.carriedForwardMinor)).toBe("45000");
    expect(minor(invoice.totalMinor)).toBe("65300");
  });

  it("always has a total that is its own period plus what was carried", async () => {
    const { service } = fakes({
      postings: [{ id: "t1", amountMinor: 123n }],
      earlierIssuedTotal: 77n,
    });

    const invoice = await service.draft({ storeId: STORE, now: NOW });
    expect(invoice.totalMinor).toBe(
      invoice.subtotalMinor + invoice.carriedForwardMinor,
    );
  });

  it("rebuilds the lines on a re-draft rather than appending to them", async () => {
    const { service, lines } = fakes({
      postings: [{ id: "t1", amountMinor: 100n }],
      invoice: draftInvoice(),
    });

    await service.draft({ storeId: STORE, now: NOW });
    await service.draft({ storeId: STORE, now: NOW });

    expect(lines()).toHaveLength(1);
  });

  it("returns an issued invoice untouched rather than re-drafting it", async () => {
    // A seller has been told what they owe; the figures are fixed.
    const { service, lines } = fakes({
      postings: [{ id: "t1", amountMinor: 999n }],
      invoice: draftInvoice({
        status: SellerInvoiceStatus.ISSUED,
        subtotalMinor: 100n,
        totalMinor: 100n,
      }),
    });

    const invoice = await service.draft({ storeId: STORE, now: NOW });

    expect(minor(invoice.subtotalMinor)).toBe("100");
    expect(lines()).toHaveLength(0);
  });

  it("refuses to re-draft over a voided invoice", async () => {
    const { service } = fakes({
      invoice: draftInvoice({
        status: SellerInvoiceStatus.VOID,
        voidReason: "Wrong period",
      }),
    });

    await expect(service.draft({ storeId: STORE, now: NOW })).rejects.toThrow(
      /was voided/,
    );
  });

  it("names the invoice after the store and the period", async () => {
    const { service } = fakes({ postings: [{ id: "t1", amountMinor: 100n }] });
    const invoice = await service.draft({ storeId: STORE, now: NOW });
    expect(invoice.number).toBe("INV-20261214-11111111");
  });
});

describe("SellerInvoicesService.issue", () => {
  it("sets the issue date and a due date from the grace period", async () => {
    const { service } = fakes({
      invoice: draftInvoice({ subtotalMinor: 0n }),
      gracePeriodDays: 7,
    });

    const issued = await service.issue({
      invoiceId: "invoice-1",
      issuedAt: new Date("2026-12-24T00:00:00.000Z"),
    });

    expect(issued.status).toBe(SellerInvoiceStatus.ISSUED);
    expect(issued.issuedAt?.toISOString()).toBe("2026-12-24T00:00:00.000Z");
    expect(issued.dueAt?.toISOString()).toBe("2026-12-31T00:00:00.000Z");
  });

  it("makes an invoice due at once when there is no grace period", async () => {
    const { service } = fakes({
      invoice: draftInvoice(),
      gracePeriodDays: 0,
    });

    const issued = await service.issue({
      invoiceId: "invoice-1",
      issuedAt: new Date("2026-12-24T00:00:00.000Z"),
    });
    expect(issued.dueAt?.toISOString()).toBe("2026-12-24T00:00:00.000Z");
  });

  it("returns an already-issued invoice instead of issuing it twice", async () => {
    const { service } = fakes({
      invoice: draftInvoice({
        status: SellerInvoiceStatus.ISSUED,
        issuedAt: new Date("2026-12-22T00:00:00.000Z"),
      }),
    });

    const issued = await service.issue({ invoiceId: "invoice-1" });
    expect(issued.issuedAt?.toISOString()).toBe("2026-12-22T00:00:00.000Z");
  });

  it("refuses to issue a voided invoice", async () => {
    const { service } = fakes({
      invoice: draftInvoice({
        status: SellerInvoiceStatus.VOID,
        voidReason: "Wrong period",
      }),
    });

    await expect(service.issue({ invoiceId: "invoice-1" })).rejects.toThrow(
      /voided/,
    );
  });

  it("refuses to issue an invoice whose lines do not add up to its total", async () => {
    // The one thing a seller will notice and cannot be argued out of.
    // An invoice whose stated total is not what its lines come to has gone
    // wrong somewhere; issuing it would send the seller a figure its own
    // detail contradicts.
    const { service } = fakes({
      invoice: draftInvoice({ subtotalMinor: 999n, totalMinor: 999n }),
    });

    await expect(service.issue({ invoiceId: "invoice-1" })).rejects.toThrow(
      InvoicingError,
    );
  });
});

describe("SellerInvoicesService.void", () => {
  it("keeps the invoice, marked void and carrying its reason", async () => {
    // A seller sent a statement should be able to find it and see it was
    // withdrawn, rather than find nothing.
    const { service, invoices } = fakes({ invoice: draftInvoice() });

    const voided = await service.void({
      invoiceId: "invoice-1",
      reason: "Drafted for the wrong period",
    });

    expect(voided.status).toBe(SellerInvoiceStatus.VOID);
    expect(voided.voidReason).toBe("Drafted for the wrong period");
    expect(invoices).toHaveLength(1);
  });

  it("refuses to void without saying why", async () => {
    const { service } = fakes({ invoice: draftInvoice() });
    await expect(
      service.void({ invoiceId: "invoice-1", reason: "   " }),
    ).rejects.toThrow(BadRequestException);
  });
});
