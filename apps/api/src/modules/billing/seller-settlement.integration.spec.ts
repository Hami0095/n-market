import { randomUUID } from "node:crypto";
import {
  PrismaClient,
  SellerInvoiceStatus,
  SellerPaymentMethod,
  SellerPaymentStatus,
  SettlementRunStatus,
} from "@prisma/client";

/**
 * Proves the guarantees that only the database can make about settlement.
 *
 * These are the ones that matter most in this phase. A service-level guard
 * saying "a confirmed payment must have a posting" is one stray update away
 * from being gone, and what it would leave behind — a seller credited in the
 * interface and still owing in the ledger — is exactly the discrepancy nobody
 * finds until a reconciliation months later. So every statement here goes
 * around the service on purpose.
 *
 * Skipped without a DATABASE_URL so the suite still runs on a machine with no
 * database. It is not skipped quietly: the console says why.
 */
const databaseUrl = process.env.DATABASE_URL;
const describeWithDatabase = databaseUrl ? describe : describe.skip;

if (!databaseUrl)
  console.warn(
    "seller-settlement.integration.spec: no DATABASE_URL, skipping the database-enforced guarantees",
  );

describeWithDatabase("settlement tables", () => {
  // The database is remote, so every statement is a network round trip.
  jest.setTimeout(60_000);

  // Connected in beforeAll rather than here, because Jest runs the body of a
  // skipped describe.
  let prisma: PrismaClient;

  /** Everything hangs off one store, so a crashed run is still swept: it
   * cascades to the profile, its invoices and its payments. */
  const userId = randomUUID();
  let storeId: string;
  let profileId: string;
  const settlementIds: string[] = [];

  const PERIOD_START = new Date("2026-12-14T00:00:00.000Z");
  const PERIOD_END = new Date("2026-12-21T00:00:00.000Z");

  beforeAll(async () => {
    prisma = new PrismaClient();
    const user = await prisma.user.create({
      data: {
        id: userId,
        firstName: "Settlement",
        lastName: "Fixture",
        sellerProfile: {
          create: {
            displayName: "Settlement fixture",
            stores: {
              create: { name: "Settlement fixture", slug: `it-${userId}` },
            },
          },
        },
      },
      select: {
        sellerProfile: { select: { stores: { select: { id: true } } } },
      },
    });
    storeId = user.sellerProfile!.stores[0]!.id;

    const profile = await prisma.sellerBillingProfile.create({
      data: { storeId, legalName: "Settlement fixture" },
      select: { id: true },
    });
    profileId = profile.id;
  });

  afterAll(async () => {
    // A confirmed payment's allocations cannot be removed through the trigger,
    // and neither can an issued invoice's lines, so both guards are dropped
    // for the length of the cleanup and put straight back.
    const guards = [
      [
        '"seller_payment_allocations"',
        '"seller_payment_allocations_frozen_once_confirmed"',
      ],
      ['"seller_invoice_lines"', '"seller_invoice_lines_frozen_once_issued"'],
    ] as const;

    for (const [table, trigger] of guards)
      await prisma.$executeRawUnsafe(
        `ALTER TABLE ${table} DISABLE TRIGGER ${trigger}`,
      );

    try {
      // Allocations and payments go before the invoices they point at, which
      // are RESTRICT rather than CASCADE on purpose.
      await prisma.sellerPaymentAllocation.deleteMany({
        where: { payment: { storeId } },
      });
      await prisma.sellerPayment.deleteMany({ where: { storeId } });
      await prisma.sellerInvoiceLine.deleteMany({
        where: { invoice: { storeId } },
      });
      await prisma.sellerInvoice.deleteMany({ where: { storeId } });
      await prisma.user.deleteMany({ where: { id: userId } });
      await prisma.settlement.deleteMany({
        where: { id: { in: settlementIds } },
      });

      // The postings this file wrote to give payments something to point at.
      // Swept on the key prefix, so a run that crashed before reaching here is
      // cleared by the next one rather than leaving debris in the book.
      await prisma.$executeRawUnsafe(
        'ALTER TABLE "ledger_transactions" DISABLE TRIGGER "ledger_transactions_immutable"',
      );
      await prisma.$executeRawUnsafe(
        'ALTER TABLE "ledger_entries" DISABLE TRIGGER "ledger_entries_immutable"',
      );
      try {
        const mine = await prisma.ledgerTransaction.findMany({
          where: { idempotencyKey: { startsWith: "it:settlement:" } },
          select: { id: true },
        });
        const ids = mine.map((row) => row.id);
        await prisma.ledgerEntry.deleteMany({
          where: { transactionId: { in: ids } },
        });
        await prisma.ledgerTransaction.deleteMany({
          where: { id: { in: ids } },
        });
        // A seller-scoped account whose store does not exist is debris by
        // definition, and an account with no entries left is this file's.
        await prisma.ledgerAccount.deleteMany({
          where: { entries: { none: {} } },
        });
      } finally {
        await prisma.$executeRawUnsafe(
          'ALTER TABLE "ledger_entries" ENABLE TRIGGER "ledger_entries_immutable"',
        );
        await prisma.$executeRawUnsafe(
          'ALTER TABLE "ledger_transactions" ENABLE TRIGGER "ledger_transactions_immutable"',
        );
      }
    } finally {
      for (const [table, trigger] of guards)
        await prisma.$executeRawUnsafe(
          `ALTER TABLE ${table} ENABLE TRIGGER ${trigger}`,
        );
      await prisma.$disconnect();
    }
  });

  let nextWeek = 0;

  /**
   * An issued invoice for a fresh period, charging `subtotalMinor` for its own
   * week. Built as a draft and then issued, because an issued invoice's lines
   * are frozen.
   */
  async function issuedInvoice(subtotalMinor: bigint) {
    const offset = ++nextWeek * 7 * 24 * 60 * 60 * 1000;
    const invoice = await prisma.sellerInvoice.create({
      data: {
        profileId,
        storeId,
        number: `IT-${randomUUID().slice(0, 12)}`,
        currency: "PKR",
        periodStart: new Date(PERIOD_START.getTime() - offset),
        periodEnd: new Date(PERIOD_END.getTime() - offset),
        subtotalMinor,
        carriedForwardMinor: 0n,
        totalMinor: subtotalMinor,
        lines: {
          create: {
            description: "Platform fee on a delivered order",
            amountMinor: subtotalMinor,
          },
        },
      },
      select: { id: true, number: true },
    });

    const now = new Date();
    await prisma.sellerInvoice.update({
      where: { id: invoice.id },
      data: { status: SellerInvoiceStatus.ISSUED, issuedAt: now, dueAt: now },
    });
    return invoice;
  }

  async function pendingPayment(amountMinor: bigint) {
    return prisma.sellerPayment.create({
      data: {
        profileId,
        storeId,
        reference: `IT-PAY-${randomUUID().slice(0, 12)}`,
        method: SellerPaymentMethod.BANK_TRANSFER,
        currency: "PKR",
        amountMinor,
        receivedAt: new Date(),
      },
      select: { id: true, reference: true },
    });
  }

  /** A balanced posting, so a payment can be legitimately confirmed. */
  async function posting() {
    const cash = await prisma.ledgerAccount.upsert({
      where: {
        id:
          (
            await prisma.ledgerAccount.findFirst({
              where: { code: "PLATFORM_CASH", currency: "PKR", storeId: null },
              select: { id: true },
            })
          )?.id ?? randomUUID(),
      },
      update: {},
      create: {
        code: "PLATFORM_CASH",
        kind: "ASSET",
        normal: "DEBIT",
        currency: "PKR",
        name: "Platform cash",
      },
      select: { id: true },
    });
    const receivable = await prisma.ledgerAccount.create({
      data: {
        code: "SELLER_RECEIVABLE",
        kind: "ASSET",
        normal: "DEBIT",
        currency: "PKR",
        storeId: randomUUID(),
        name: "Receivable",
      },
      select: { id: true },
    });

    return prisma.ledgerTransaction.create({
      data: {
        idempotencyKey: `it:settlement:${randomUUID()}`,
        kind: "SELLER_PAYMENT_RECEIVED",
        description: "Payment received from seller",
        currency: "PKR",
        occurredAt: new Date(),
        entries: {
          create: [
            { accountId: cash.id, direction: "DEBIT", amountMinor: 100n },
            {
              accountId: receivable.id,
              direction: "CREDIT",
              amountMinor: 100n,
            },
          ],
        },
      },
      select: { id: true },
    });
  }

  describe("seller_payments", () => {
    it("refuses a payment of nothing", async () => {
      await expect(pendingPayment(0n)).rejects.toThrow(
        /seller_payments_amount_positive/,
      );
    });

    it("refuses a negative payment", async () => {
      // A refund to a seller is a reversal, not a negative receipt.
      await expect(pendingPayment(-100n)).rejects.toThrow(
        /seller_payments_amount_positive/,
      );
    });

    it("refuses the same reference twice", async () => {
      // One deposit cannot be banked twice.
      const first = await pendingPayment(100n);
      await expect(
        prisma.sellerPayment.create({
          data: {
            profileId,
            storeId,
            reference: first.reference,
            method: SellerPaymentMethod.CASH,
            currency: "PKR",
            amountMinor: 100n,
            receivedAt: new Date(),
          },
        }),
      ).rejects.toThrow();
    });

    it("refuses a confirmed payment with no posting behind it", async () => {
      // The whole point of the phase: confirmed-without-a-posting is a seller
      // credited in the interface and still owing in the books.
      const payment = await pendingPayment(100n);

      await expect(
        prisma.sellerPayment.update({
          where: { id: payment.id },
          data: {
            status: SellerPaymentStatus.CONFIRMED,
            confirmedAt: new Date(),
          },
        }),
      ).rejects.toThrow(/seller_payments_confirmed_is_recorded/);
    });

    it("refuses a confirmed payment with no confirmation time", async () => {
      const payment = await pendingPayment(100n);
      const recorded = await posting();

      await expect(
        prisma.sellerPayment.update({
          where: { id: payment.id },
          data: {
            status: SellerPaymentStatus.CONFIRMED,
            ledgerTransactionId: recorded.id,
          },
        }),
      ).rejects.toThrow(/seller_payments_confirmed_is_recorded/);
    });

    it("refuses a rejected payment with no reason", async () => {
      const payment = await pendingPayment(100n);

      await expect(
        prisma.sellerPayment.update({
          where: { id: payment.id },
          data: {
            status: SellerPaymentStatus.REJECTED,
            rejectedAt: new Date(),
          },
        }),
      ).rejects.toThrow(/seller_payments_rejected_has_reason/);
    });

    it("refuses a payment both taken and refused", async () => {
      const payment = await pendingPayment(100n);
      const recorded = await posting();

      await expect(
        prisma.sellerPayment.update({
          where: { id: payment.id },
          data: {
            status: SellerPaymentStatus.CONFIRMED,
            confirmedAt: new Date(),
            ledgerTransactionId: recorded.id,
            rejectedAt: new Date(),
            rejectionReason: "both at once",
          },
        }),
      ).rejects.toThrow(/seller_payments_not_both_outcomes/);
    });

    it("refuses to restate the money on a confirmed payment", async () => {
      const payment = await confirmed(100n);

      await expect(
        prisma.$executeRawUnsafe(
          'UPDATE "seller_payments" SET "amountMinor" = 999 WHERE "id" = $1::uuid',
          payment.id,
        ),
      ).rejects.toThrow(/has been confirmed/);
    });

    it("refuses to unconfirm a confirmed payment", async () => {
      // Undoing a receipt is a reversing posting, not an edit.
      const payment = await confirmed(100n);

      await expect(
        prisma.$executeRawUnsafe(
          `UPDATE "seller_payments" SET "status" = 'PENDING' WHERE "id" = $1::uuid`,
          payment.id,
        ),
      ).rejects.toThrow(/has been confirmed/);
    });

    it("still lets a confirmed payment be annotated", async () => {
      // A reconciliation note has to stay writable.
      const payment = await confirmed(100n);

      await prisma.sellerPayment.update({
        where: { id: payment.id },
        data: { note: "Matched against the bank statement" },
      });

      const after = await prisma.sellerPayment.findUniqueOrThrow({
        where: { id: payment.id },
        select: { note: true },
      });
      expect(after.note).toBe("Matched against the bank statement");
    });

    it("refuses to delete the posting a confirmed payment names", async () => {
      const payment = await confirmed(100n);
      const row = await prisma.sellerPayment.findUniqueOrThrow({
        where: { id: payment.id },
        select: { ledgerTransactionId: true },
      });

      await prisma.$executeRawUnsafe(
        'ALTER TABLE "ledger_transactions" DISABLE TRIGGER "ledger_transactions_immutable"',
      );
      try {
        await expect(
          prisma.ledgerTransaction.delete({
            where: { id: row.ledgerTransactionId! },
          }),
        ).rejects.toThrow();
      } finally {
        await prisma.$executeRawUnsafe(
          'ALTER TABLE "ledger_transactions" ENABLE TRIGGER "ledger_transactions_immutable"',
        );
      }
    });
  });

  /** A payment confirmed the way the service confirms one. */
  async function confirmed(amountMinor: bigint) {
    const payment = await pendingPayment(amountMinor);
    const recorded = await posting();
    await prisma.sellerPayment.update({
      where: { id: payment.id },
      data: {
        status: SellerPaymentStatus.CONFIRMED,
        confirmedAt: new Date(),
        confirmedBy: randomUUID(),
        ledgerTransactionId: recorded.id,
      },
    });
    return payment;
  }

  describe("seller_payment_allocations", () => {
    it("refuses an allocation of nothing", async () => {
      const payment = await pendingPayment(100n);
      const invoice = await issuedInvoice(100n);

      await expect(
        prisma.sellerPaymentAllocation.create({
          data: {
            paymentId: payment.id,
            invoiceId: invoice.id,
            amountMinor: 0n,
          },
        }),
      ).rejects.toThrow(/seller_payment_allocations_amount_positive/);
    });

    it("refuses to spread a payment further than it goes", async () => {
      const payment = await pendingPayment(100n);
      const first = await issuedInvoice(100n);
      const second = await issuedInvoice(100n);

      await prisma.sellerPaymentAllocation.create({
        data: { paymentId: payment.id, invoiceId: first.id, amountMinor: 60n },
      });

      await expect(
        prisma.sellerPaymentAllocation.create({
          data: {
            paymentId: payment.id,
            invoiceId: second.id,
            amountMinor: 60n,
          },
        }),
      ).rejects.toThrow(/has been allocated from it/);
    });

    it("refuses to pay an invoice more than its own period is owed", async () => {
      // Allocated against the period's own charge, never the running total:
      // the carried part of a total restates earlier invoices, and paying it
      // here would settle the same debt twice.
      const payment = await pendingPayment(500n);
      const invoice = await issuedInvoice(100n);

      await expect(
        prisma.sellerPaymentAllocation.create({
          data: {
            paymentId: payment.id,
            invoiceId: invoice.id,
            amountMinor: 101n,
          },
        }),
      ).rejects.toThrow(/has been allocated to it/);
    });

    it("refuses two payments that together over-settle one invoice", async () => {
      const invoice = await issuedInvoice(100n);
      const first = await pendingPayment(100n);
      const second = await pendingPayment(100n);

      await prisma.sellerPaymentAllocation.create({
        data: { paymentId: first.id, invoiceId: invoice.id, amountMinor: 60n },
      });

      await expect(
        prisma.sellerPaymentAllocation.create({
          data: {
            paymentId: second.id,
            invoiceId: invoice.id,
            amountMinor: 60n,
          },
        }),
      ).rejects.toThrow(/has been allocated to it/);
    });

    it("lets a rejected payment's claim be re-allocated", async () => {
      // A refused claim is not money and must not block the real payment.
      const invoice = await issuedInvoice(100n);
      const refused = await pendingPayment(100n);
      await prisma.sellerPaymentAllocation.create({
        data: {
          paymentId: refused.id,
          invoiceId: invoice.id,
          amountMinor: 100n,
        },
      });
      await prisma.sellerPayment.update({
        where: { id: refused.id },
        data: {
          status: SellerPaymentStatus.REJECTED,
          rejectedAt: new Date(),
          rejectionReason: "No such transfer",
        },
      });

      const real = await pendingPayment(100n);
      await prisma.sellerPaymentAllocation.create({
        data: { paymentId: real.id, invoiceId: invoice.id, amountMinor: 100n },
      });

      const claims = await prisma.sellerPaymentAllocation.count({
        where: { invoiceId: invoice.id },
      });
      expect(claims).toBe(2);
    });

    it("refuses any allocation to a credit period", async () => {
      // The seller is owed, not owing.
      const payment = await pendingPayment(500n);
      const credit = await issuedInvoice(-5_000n);

      await expect(
        prisma.sellerPaymentAllocation.create({
          data: {
            paymentId: payment.id,
            invoiceId: credit.id,
            amountMinor: 1n,
          },
        }),
      ).rejects.toThrow(/has been allocated to it/);
    });

    it("refuses two allocations from one payment to one invoice", async () => {
      // Topping up changes the row rather than adding a second.
      const payment = await pendingPayment(500n);
      const invoice = await issuedInvoice(500n);

      await prisma.sellerPaymentAllocation.create({
        data: {
          paymentId: payment.id,
          invoiceId: invoice.id,
          amountMinor: 100n,
        },
      });

      await expect(
        prisma.sellerPaymentAllocation.create({
          data: {
            paymentId: payment.id,
            invoiceId: invoice.id,
            amountMinor: 100n,
          },
        }),
      ).rejects.toThrow();
    });

    it("freezes the allocations of a confirmed payment", async () => {
      const invoice = await issuedInvoice(100n);
      const payment = await pendingPayment(100n);
      await prisma.sellerPaymentAllocation.create({
        data: {
          paymentId: payment.id,
          invoiceId: invoice.id,
          amountMinor: 100n,
        },
      });

      const recorded = await posting();
      await prisma.sellerPayment.update({
        where: { id: payment.id },
        data: {
          status: SellerPaymentStatus.CONFIRMED,
          confirmedAt: new Date(),
          ledgerTransactionId: recorded.id,
        },
      });

      await expect(
        prisma.sellerPaymentAllocation.updateMany({
          where: { paymentId: payment.id },
          data: { amountMinor: 1n },
        }),
      ).rejects.toThrow(/UPDATE is not allowed/);

      await expect(
        prisma.sellerPaymentAllocation.deleteMany({
          where: { paymentId: payment.id },
        }),
      ).rejects.toThrow(/DELETE is not allowed/);
    });

    it("refuses to delete an invoice that has been paid against", async () => {
      // The allocation is the record that this statement was settled.
      const invoice = await issuedInvoice(100n);
      const payment = await pendingPayment(100n);
      await prisma.sellerPaymentAllocation.create({
        data: {
          paymentId: payment.id,
          invoiceId: invoice.id,
          amountMinor: 100n,
        },
      });

      await expect(
        prisma.sellerInvoice.delete({ where: { id: invoice.id } }),
      ).rejects.toThrow();
    });
  });

  describe("settlements", () => {
    async function run(over: Record<string, unknown> = {}) {
      const offset = ++nextWeek * 7 * 24 * 60 * 60 * 1000;
      const row = await prisma.settlement.create({
        data: {
          periodStart: new Date(PERIOD_START.getTime() - offset),
          periodEnd: new Date(PERIOD_END.getTime() - offset),
          currency: "PKR",
          ...over,
        },
        select: { id: true, periodStart: true, periodEnd: true },
      });
      settlementIds.push(row.id);
      return row;
    }

    it("refuses two runs for one week and currency", async () => {
      // This index, not a flag in the job, is what stops a retry billing a
      // week twice.
      const first = await run();

      await expect(
        prisma.settlement.create({
          data: {
            periodStart: first.periodStart,
            periodEnd: first.periodEnd,
            currency: "PKR",
          },
        }),
      ).rejects.toThrow();
    });

    it("refuses a week that ends before it starts", async () => {
      await expect(
        prisma.settlement.create({
          data: { periodStart: PERIOD_END, periodEnd: PERIOD_START },
        }),
      ).rejects.toThrow(/settlements_period_ordered/);
    });

    it("refuses a run that says it failed without saying why", async () => {
      const row = await run();

      await expect(
        prisma.settlement.update({
          where: { id: row.id },
          data: { status: SettlementRunStatus.FAILED },
        }),
      ).rejects.toThrow(/settlements_outcome_explained/);
    });

    it("refuses a run that says it finished without a time", async () => {
      const row = await run();

      await expect(
        prisma.settlement.update({
          where: { id: row.id },
          data: { status: SettlementRunStatus.COMPLETED },
        }),
      ).rejects.toThrow(/settlements_outcome_explained/);
    });

    it("refuses a negative count of what it produced", async () => {
      const row = await run();

      await expect(
        prisma.settlement.update({
          where: { id: row.id },
          data: { invoiceCount: -1 },
        }),
      ).rejects.toThrow(/settlements_counts_non_negative/);
    });

    it("keeps an invoice when the run that produced it is deleted", async () => {
      // The run is bookkeeping about a job. The invoice states postings that
      // really happened, and must outlive it.
      const row = await run();
      const invoice = await issuedInvoice(100n);
      await prisma.sellerInvoice.update({
        where: { id: invoice.id },
        data: { settlementId: row.id },
      });

      await prisma.settlement.delete({ where: { id: row.id } });

      const after = await prisma.sellerInvoice.findUniqueOrThrow({
        where: { id: invoice.id },
        select: { settlementId: true, status: true },
      });
      expect(after.settlementId).toBeNull();
      expect(after.status).toBe(SellerInvoiceStatus.ISSUED);
    });
  });
});
