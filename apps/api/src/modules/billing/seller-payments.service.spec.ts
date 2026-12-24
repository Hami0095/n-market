import { BadRequestException } from "@nestjs/common";
import {
  LedgerDirection,
  SellerInvoiceStatus,
  SellerPaymentMethod,
  SellerPaymentStatus,
} from "@prisma/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import type { LedgerService } from "../ledger/ledger.service";
import type { BillingEventsService } from "./billing-events.service";
import type { SellerBillingService } from "./seller-billing.service";
import type { SellerInvoicesService } from "./seller-invoices.service";
import { PaymentError, SellerPaymentsService } from "./seller-payments.service";

/**
 * Jest serialises a failed assertion with JSON.stringify, which throws on a
 * bigint, so amounts are compared as strings.
 */
const minor = (value: bigint | number | null | undefined): string =>
  String(value);

const STORE = "11111111-1111-1111-1111-111111111111";
const OTHER_STORE = "22222222-2222-2222-2222-222222222222";
const RECEIVED = new Date("2026-12-22T09:00:00.000Z");

type InvoiceRow = {
  id: string;
  number: string;
  storeId?: string;
  status?: SellerInvoiceStatus;
  currency?: string;
  subtotalMinor: bigint;
  periodStart?: Date;
  /** Already claimed by a payment that is not rejected. */
  claimedMinor?: bigint;
};

type Options = {
  invoices?: InvoiceRow[];
  payment?: Record<string, unknown>;
  postFails?: Error;
};

function fakes(options: Options = {}) {
  const invoiceRows = (options.invoices ?? []).map((row, index) => ({
    storeId: STORE,
    status: SellerInvoiceStatus.ISSUED,
    currency: "PKR",
    claimedMinor: 0n,
    periodStart: new Date(Date.UTC(2026, 10, index + 1)),
    ...row,
  }));

  const payments: Array<Record<string, unknown>> = options.payment
    ? [options.payment]
    : [];
  const allocations: Array<Record<string, unknown>> = [];
  const posted: Array<Record<string, unknown>> = [];
  let nextId = 0;

  const profile = { id: "profile-1", storeId: STORE, currency: "PKR" };

  const client = {
    $queryRaw: async () => [],
    sellerPayment: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = {
          id: `payment-${++nextId}`,
          status: SellerPaymentStatus.PENDING,
          confirmedAt: null,
          rejectedAt: null,
          ledgerTransactionId: null,
          ...data,
        };
        payments.push(row);
        return row;
      },
      findUniqueOrThrow: async () => {
        const found = payments[0];
        if (!found) throw new Error("no such payment");
        return { ...found, allocations: [...allocations] };
      },
      findFirst: async () =>
        payments[0] ? { ...payments[0], allocations } : null,
      findMany: async () => payments.map((p) => ({ ...p, allocations })),
      update: async ({ data }: { data: Record<string, unknown> }) => {
        Object.assign(payments[0], data);
        return { ...payments[0], allocations: [...allocations] };
      },
    },
    sellerPaymentAllocation: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        allocations.push(data);
        return data;
      },
    },
    sellerInvoice: {
      findUniqueOrThrow: async ({ where }: { where: { id: string } }) => {
        const found = invoiceRows.find((row) => row.id === where.id);
        if (!found) throw new Error("no such invoice");
        return found;
      },
      findMany: async () =>
        [...invoiceRows]
          .sort((a, b) => a.periodStart.getTime() - b.periodStart.getTime())
          .map((row) => ({
            id: row.id,
            subtotalMinor: row.subtotalMinor,
            allocations: row.claimedMinor
              ? [{ amountMinor: row.claimedMinor }]
              : [],
          })),
    },
  };

  const prisma = {
    ...client,
    $transaction: async <T>(work: (tx: unknown) => Promise<T>) => work(client),
  };

  const accounts: string[] = [];
  const ledger = {
    ensureAccount: async ({ code }: { code: string }) => {
      accounts.push(code);
      return { id: `account-${code}` };
    },
    post: async (request: Record<string, unknown>) => {
      if (options.postFails) throw options.postFails;
      const row = { id: `posting-${posted.length + 1}`, ...request };
      posted.push(row);
      return row;
    },
    reverse: async (request: Record<string, unknown>) => {
      posted.push({ id: "reversal", ...request });
      return { id: "reversal" };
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

  const billing = { ensureProfile: async () => profile };
  const invoices = {};

  return {
    service: new SellerPaymentsService(
      prisma as unknown as PrismaService,
      ledger as unknown as LedgerService,
      billing as unknown as SellerBillingService,
      invoices as unknown as SellerInvoicesService,
      events as unknown as BillingEventsService,
    ),
    recorded,
    payments,
    allocations,
    posted,
    accounts,
  };
}

const invoice = (over: Partial<InvoiceRow> & { id: string }): InvoiceRow => ({
  number: `INV-${over.id}`,
  subtotalMinor: 20_300n,
  ...over,
});

const confirmedPayment = (over: Record<string, unknown> = {}) => ({
  id: "payment-1",
  storeId: STORE,
  reference: "DEP-1",
  method: SellerPaymentMethod.BANK_TRANSFER,
  status: SellerPaymentStatus.CONFIRMED,
  currency: "PKR",
  amountMinor: 20_300n,
  receivedAt: RECEIVED,
  confirmedAt: new Date(),
  ledgerTransactionId: "posting-1",
  ...over,
});

const pendingPayment = (over: Record<string, unknown> = {}) =>
  confirmedPayment({
    status: SellerPaymentStatus.PENDING,
    confirmedAt: null,
    ledgerTransactionId: null,
    ...over,
  });

describe("SellerPaymentsService.record", () => {
  it("records a payment as pending, posting nothing", async () => {
    // A payment somebody has told us about is not money.
    const { service, posted } = fakes();

    const payment = await service.record({
      storeId: STORE,
      reference: "DEP-1",
      method: SellerPaymentMethod.BANK_TRANSFER,
      amountMinor: 20_300n,
      receivedAt: RECEIVED,
    });

    expect(payment.status).toBe(SellerPaymentStatus.PENDING);
    expect(posted).toHaveLength(0);
  });

  it.each([0n, -1n])("refuses an amount of %s", async (amountMinor) => {
    const { service } = fakes();
    await expect(
      service.record({
        storeId: STORE,
        reference: "DEP-1",
        method: SellerPaymentMethod.CASH,
        amountMinor,
        receivedAt: RECEIVED,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it("refuses a payment with no reference", async () => {
    // The reference is what stops one deposit being banked twice.
    const { service } = fakes();
    await expect(
      service.record({
        storeId: STORE,
        reference: "   ",
        method: SellerPaymentMethod.CASH,
        amountMinor: 100n,
        receivedAt: RECEIVED,
      }),
    ).rejects.toThrow(/reference/);
  });

  it("spreads an unallocated payment over the oldest invoices first", async () => {
    const { service, allocations } = fakes({
      invoices: [
        invoice({ id: "old", subtotalMinor: 10_000n }),
        invoice({ id: "new", subtotalMinor: 10_000n }),
      ],
    });

    await service.record({
      storeId: STORE,
      reference: "DEP-1",
      method: SellerPaymentMethod.BANK_TRANSFER,
      amountMinor: 12_000n,
      receivedAt: RECEIVED,
    });

    expect(allocations).toHaveLength(2);
    expect(allocations[0]).toMatchObject({ invoiceId: "old" });
    expect(minor(allocations[0].amountMinor as bigint)).toBe("10000");
    expect(minor(allocations[1].amountMinor as bigint)).toBe("2000");
  });

  it("leaves an overpayment unallocated rather than inventing a statement", async () => {
    // A seller who overpays has a credit, not a paid invoice that never was.
    const { service, allocations } = fakes({
      invoices: [invoice({ id: "only", subtotalMinor: 10_000n })],
    });

    await service.record({
      storeId: STORE,
      reference: "DEP-1",
      method: SellerPaymentMethod.CASH,
      amountMinor: 25_000n,
      receivedAt: RECEIVED,
    });

    expect(allocations).toHaveLength(1);
    expect(minor(allocations[0].amountMinor as bigint)).toBe("10000");
  });

  it("skips an invoice already settled", async () => {
    const { service, allocations } = fakes({
      invoices: [
        invoice({ id: "paid", subtotalMinor: 10_000n, claimedMinor: 10_000n }),
        invoice({ id: "open", subtotalMinor: 10_000n }),
      ],
    });

    await service.record({
      storeId: STORE,
      reference: "DEP-1",
      method: SellerPaymentMethod.CASH,
      amountMinor: 10_000n,
      receivedAt: RECEIVED,
    });

    expect(allocations).toHaveLength(1);
    expect(allocations[0]).toMatchObject({ invoiceId: "open" });
  });

  it("skips a credit period, which owes nothing", async () => {
    const { service, allocations } = fakes({
      invoices: [invoice({ id: "credit", subtotalMinor: -5_000n })],
    });

    await service.record({
      storeId: STORE,
      reference: "DEP-1",
      method: SellerPaymentMethod.CASH,
      amountMinor: 10_000n,
      receivedAt: RECEIVED,
    });

    expect(allocations).toHaveLength(0);
  });

  it("refuses to spread a payment further than it goes", async () => {
    const { service } = fakes({
      invoices: [
        invoice({ id: "a", subtotalMinor: 10_000n }),
        invoice({ id: "b", subtotalMinor: 10_000n }),
      ],
    });

    await expect(
      service.record({
        storeId: STORE,
        reference: "DEP-1",
        method: SellerPaymentMethod.CASH,
        amountMinor: 10_000n,
        receivedAt: RECEIVED,
        allocations: [
          { invoiceId: "a", amountMinor: 6_000n },
          { invoiceId: "b", amountMinor: 6_000n },
        ],
      }),
    ).rejects.toThrow(PaymentError);
  });

  it("refuses to pay down another store's invoice", async () => {
    // Never trust an invoice id from outside: this would move a debt between
    // two sets of books.
    const { service } = fakes({
      invoices: [invoice({ id: "theirs", storeId: OTHER_STORE })],
    });

    await expect(
      service.record({
        storeId: STORE,
        reference: "DEP-1",
        method: SellerPaymentMethod.CASH,
        amountMinor: 100n,
        receivedAt: RECEIVED,
        allocations: [{ invoiceId: "theirs", amountMinor: 100n }],
      }),
    ).rejects.toThrow(/another store/);
  });

  it("refuses to pay an invoice that has not been issued", async () => {
    const { service } = fakes({
      invoices: [invoice({ id: "draft", status: SellerInvoiceStatus.DRAFT })],
    });

    await expect(
      service.record({
        storeId: STORE,
        reference: "DEP-1",
        method: SellerPaymentMethod.CASH,
        amountMinor: 100n,
        receivedAt: RECEIVED,
        allocations: [{ invoiceId: "draft", amountMinor: 100n }],
      }),
    ).rejects.toThrow(/not been issued/);
  });

  it("refuses to settle an invoice in another currency", async () => {
    const { service } = fakes({
      invoices: [invoice({ id: "usd", currency: "USD" })],
    });

    await expect(
      service.record({
        storeId: STORE,
        reference: "DEP-1",
        method: SellerPaymentMethod.CASH,
        amountMinor: 100n,
        receivedAt: RECEIVED,
        allocations: [{ invoiceId: "usd", amountMinor: 100n }],
      }),
    ).rejects.toThrow(/PKR/);
  });

  it.each([0n, -100n])("refuses an allocation of %s", async (amountMinor) => {
    const { service } = fakes({ invoices: [invoice({ id: "a" })] });
    await expect(
      service.record({
        storeId: STORE,
        reference: "DEP-1",
        method: SellerPaymentMethod.CASH,
        amountMinor: 1_000n,
        receivedAt: RECEIVED,
        allocations: [{ invoiceId: "a", amountMinor }],
      }),
    ).rejects.toThrow(/positive/);
  });
});

describe("SellerPaymentsService.confirm", () => {
  it("records the money against the receivable", async () => {
    const { service, posted } = fakes({ payment: pendingPayment() });

    await service.confirm({ paymentId: "payment-1", confirmedBy: "staff-1" });

    expect(posted).toHaveLength(1);
    expect(posted[0]).toMatchObject({ kind: "SELLER_PAYMENT_RECEIVED" });
    const lines = posted[0].lines as Array<{
      accountId: string;
      direction: LedgerDirection;
      amountMinor: bigint;
    }>;
    expect(lines).toEqual([
      {
        accountId: "account-PLATFORM_CASH",
        direction: LedgerDirection.DEBIT,
        amountMinor: 20_300n,
      },
      {
        accountId: "account-SELLER_RECEIVABLE",
        direction: LedgerDirection.CREDIT,
        amountMinor: 20_300n,
      },
    ]);
  });

  it("dates the posting when the money moved, not when it was checked", async () => {
    // A settlement period is cut on occurredAt, so a transfer made inside the
    // week belongs to that week even if nobody looked at it until later.
    const { service, posted } = fakes({ payment: pendingPayment() });

    await service.confirm({
      paymentId: "payment-1",
      confirmedBy: "staff-1",
      confirmedAt: new Date("2026-12-30T00:00:00.000Z"),
    });

    expect((posted[0].occurredAt as Date).toISOString()).toBe(
      RECEIVED.toISOString(),
    );
  });

  it("writes the posting and the confirmation together", async () => {
    const { service, payments } = fakes({ payment: pendingPayment() });

    const confirmed = await service.confirm({
      paymentId: "payment-1",
      confirmedBy: "staff-1",
    });

    expect(confirmed.status).toBe(SellerPaymentStatus.CONFIRMED);
    expect(payments[0].ledgerTransactionId).toBe("posting-1");
    expect(payments[0].confirmedBy).toBe("staff-1");
  });

  it("leaves the payment unconfirmed if the posting fails", async () => {
    // Confirmed with no posting is a seller credited in the interface and
    // still owing in the books.
    const { service, payments } = fakes({
      payment: pendingPayment(),
      postFails: new Error("ledger unavailable"),
    });

    await expect(
      service.confirm({ paymentId: "payment-1", confirmedBy: "staff-1" }),
    ).rejects.toThrow(/ledger unavailable/);

    expect(payments[0].status).toBe(SellerPaymentStatus.PENDING);
    expect(payments[0].ledgerTransactionId).toBeNull();
  });

  it("keys the posting to the payment, so a replay cannot credit twice", async () => {
    const { service, posted } = fakes({ payment: pendingPayment() });

    await service.confirm({ paymentId: "payment-1", confirmedBy: "staff-1" });

    expect(posted[0].idempotencyKey).toBe("settlement:payment:payment-1");
  });

  it("returns an already-confirmed payment instead of posting again", async () => {
    const { service, posted } = fakes({ payment: confirmedPayment() });

    const confirmed = await service.confirm({
      paymentId: "payment-1",
      confirmedBy: "staff-2",
    });

    expect(confirmed.status).toBe(SellerPaymentStatus.CONFIRMED);
    expect(posted).toHaveLength(0);
  });

  it("refuses to confirm a rejected payment", async () => {
    const { service } = fakes({
      payment: pendingPayment({
        status: SellerPaymentStatus.REJECTED,
        rejectedAt: new Date(),
        rejectionReason: "No such transfer",
      }),
    });

    await expect(
      service.confirm({ paymentId: "payment-1", confirmedBy: "staff-1" }),
    ).rejects.toThrow(/rejected/);
  });

  it("posts a write-off to an expense, never to cash", async () => {
    // The platform never received this money. Recording it as a receipt would
    // overstate what it holds.
    const { service, posted } = fakes({
      payment: pendingPayment({ method: SellerPaymentMethod.WRITE_OFF }),
    });

    await service.confirm({ paymentId: "payment-1", confirmedBy: "staff-1" });

    expect(posted[0]).toMatchObject({ kind: "SELLER_DEBT_WRITTEN_OFF" });
    const lines = posted[0].lines as Array<{ accountId: string }>;
    expect(lines[0].accountId).toBe("account-SELLER_DEBT_WRITE_OFF");
  });

  it("resolves its accounts before opening the transaction", async () => {
    // Looking accounts up while holding a row lock is what exceeded Prisma's
    // five-second interactive limit on the delivery path.
    const { service, accounts } = fakes({ payment: pendingPayment() });

    await service.confirm({ paymentId: "payment-1", confirmedBy: "staff-1" });

    expect(accounts).toEqual(["SELLER_RECEIVABLE", "PLATFORM_CASH"]);
  });
});

describe("SellerPaymentsService.reject", () => {
  it("keeps the payment, marked rejected and carrying its reason", async () => {
    const { service, payments } = fakes({ payment: pendingPayment() });

    const rejected = await service.reject({
      paymentId: "payment-1",
      reason: "No transfer found for that reference",
    });

    expect(rejected.status).toBe(SellerPaymentStatus.REJECTED);
    expect(payments).toHaveLength(1);
  });

  it("refuses to reject without saying why", async () => {
    const { service } = fakes({ payment: pendingPayment() });
    await expect(
      service.reject({ paymentId: "payment-1", reason: " " }),
    ).rejects.toThrow(BadRequestException);
  });

  it("refuses to reject a confirmed payment", async () => {
    // The money was received and the books say so. Undoing that is a
    // reversal, not a rejection.
    const { service } = fakes({ payment: confirmedPayment() });

    await expect(
      service.reject({ paymentId: "payment-1", reason: "Changed my mind" }),
    ).rejects.toThrow(/Reverse the posting/);
  });
});

describe("SellerPaymentsService.reverse", () => {
  it("reverses the posting rather than editing it", async () => {
    const { service, posted } = fakes({ payment: confirmedPayment() });

    await service.reverse({
      paymentId: "payment-1",
      reason: "The transfer bounced",
    });

    expect(posted).toHaveLength(1);
    expect(posted[0]).toMatchObject({ transactionId: "posting-1" });
    expect(posted[0].idempotencyKey).toBe(
      "settlement:payment:reversed:payment-1",
    );
  });

  it("refuses to reverse a payment that was never posted", async () => {
    const { service } = fakes({ payment: pendingPayment() });

    await expect(
      service.reverse({ paymentId: "payment-1", reason: "bounced" }),
    ).rejects.toThrow(/nothing to reverse/);
  });

  it("refuses to reverse without saying why", async () => {
    const { service } = fakes({ payment: confirmedPayment() });
    await expect(
      service.reverse({ paymentId: "payment-1", reason: "" }),
    ).rejects.toThrow(BadRequestException);
  });
});
