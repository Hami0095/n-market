import { randomUUID } from "node:crypto";
import { PrismaClient, SellerInvoiceStatus } from "@prisma/client";

/**
 * Proves the guarantees that only the database can make about an invoice.
 *
 * The unit tests check what the invoicing service refuses. These check what
 * the *tables* refuse, which is the part a seller can rely on: a service-level
 * guard is bypassed by one stray `prisma.sellerInvoice.update`, by the next
 * migration, or by a single psql session. Every statement here goes around the
 * service on purpose, exactly the way a mistake would.
 *
 * Skipped without a DATABASE_URL so the suite still runs on a machine with no
 * database. It is not skipped quietly: the console says why.
 */
const databaseUrl = process.env.DATABASE_URL;
const describeWithDatabase = databaseUrl ? describe : describe.skip;

if (!databaseUrl)
  console.warn(
    "seller-invoices.integration.spec: no DATABASE_URL, skipping the database-enforced guarantees",
  );

describeWithDatabase("seller invoice tables", () => {
  // The database is remote, so every statement is a network round trip.
  jest.setTimeout(60_000);

  // Connected in beforeAll rather than here, because Jest runs the body of a
  // skipped describe: building a client at this point would open a connection
  // on a machine that has no database and then never close it.
  let prisma: PrismaClient;

  /**
   * Everything this file writes hangs off one store, so a run that crashed
   * before its own cleanup is still swept: the store cascades.
   */
  const userId = randomUUID();
  let storeId: string;
  let profileId: string;

  const PERIOD_START = new Date("2026-12-14T00:00:00.000Z");
  const PERIOD_END = new Date("2026-12-21T00:00:00.000Z");

  beforeAll(async () => {
    prisma = new PrismaClient();
    const user = await prisma.user.create({
      data: {
        id: userId,
        firstName: "Invoice",
        lastName: "Fixture",
        sellerProfile: {
          create: {
            displayName: "Invoice fixture",
            stores: {
              create: { name: "Invoice fixture", slug: `it-${userId}` },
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
      data: { storeId, legalName: "Invoice fixture" },
      select: { id: true },
    });
    profileId = profile.id;
  });

  afterAll(async () => {
    // An issued invoice's lines cannot be deleted through the trigger, so the
    // trigger is dropped for the length of the cleanup and put straight back.
    await prisma.$executeRawUnsafe(
      'ALTER TABLE "seller_invoice_lines" DISABLE TRIGGER "seller_invoice_lines_frozen_once_issued"',
    );
    try {
      // The store cascades to the billing profile, and that to the invoices.
      await prisma.user.deleteMany({ where: { id: userId } });
    } finally {
      await prisma.$executeRawUnsafe(
        'ALTER TABLE "seller_invoice_lines" ENABLE TRIGGER "seller_invoice_lines_frozen_once_issued"',
      );
      await prisma.$disconnect();
    }
  });

  let nextWeek = 0;

  /**
   * A fresh period each time, so the (store, period) index never collides.
   *
   * Always built as a draft and then moved to its status, because that is the
   * only order the tables allow: an issued invoice's lines are frozen, so they
   * cannot be written alongside the issue itself.
   */
  async function freshInvoice(status: SellerInvoiceStatus) {
    const offset = ++nextWeek * 7 * 24 * 60 * 60 * 1000;
    const periodStart = new Date(PERIOD_START.getTime() - offset);
    const periodEnd = new Date(PERIOD_END.getTime() - offset);
    const invoice = await prisma.sellerInvoice.create({
      data: {
        profileId,
        storeId,
        number: `IT-${randomUUID().slice(0, 12)}`,
        currency: "PKR",
        periodStart,
        periodEnd,
        subtotalMinor: 20_300n,
        carriedForwardMinor: 0n,
        totalMinor: 20_300n,
        lines: {
          create: {
            description: "Platform fee on a delivered order",
            amountMinor: 20_300n,
          },
        },
      },
      select: { id: true, number: true },
    });

    if (status === SellerInvoiceStatus.DRAFT) return invoice;

    const now = new Date();
    await prisma.sellerInvoice.update({
      where: { id: invoice.id },
      data:
        status === SellerInvoiceStatus.ISSUED
          ? { status, issuedAt: now, dueAt: now }
          : { status, voidedAt: now, voidReason: "fixture" },
    });
    return invoice;
  }

  it("refuses to restate the money on an issued invoice", async () => {
    const invoice = await freshInvoice(SellerInvoiceStatus.ISSUED);

    await expect(
      prisma.$executeRawUnsafe(
        'UPDATE "seller_invoices" SET "subtotalMinor" = 1, "totalMinor" = 1 WHERE "id" = $1::uuid',
        invoice.id,
      ),
    ).rejects.toThrow(/has been issued/);
  });

  it("refuses to move the period of an issued invoice", async () => {
    const invoice = await freshInvoice(SellerInvoiceStatus.ISSUED);

    await expect(
      prisma.$executeRawUnsafe(
        'UPDATE "seller_invoices" SET "periodEnd" = "periodEnd" + interval \'1 day\' WHERE "id" = $1::uuid',
        invoice.id,
      ),
    ).rejects.toThrow(/has been issued/);
  });

  it("still lets an issued invoice be voided", async () => {
    // Voiding is the sanctioned correction, so it must stay open.
    const invoice = await freshInvoice(SellerInvoiceStatus.ISSUED);

    await prisma.sellerInvoice.update({
      where: { id: invoice.id },
      data: {
        status: SellerInvoiceStatus.VOID,
        voidedAt: new Date(),
        voidReason: "Issued against the wrong period",
      },
    });

    const after = await prisma.sellerInvoice.findUniqueOrThrow({
      where: { id: invoice.id },
      select: { status: true },
    });
    expect(after.status).toBe(SellerInvoiceStatus.VOID);
  });

  it("lets a draft invoice be restated freely", async () => {
    const invoice = await freshInvoice(SellerInvoiceStatus.DRAFT);

    await prisma.sellerInvoice.update({
      where: { id: invoice.id },
      data: { subtotalMinor: 500n, carriedForwardMinor: 0n, totalMinor: 500n },
    });

    const after = await prisma.sellerInvoice.findUniqueOrThrow({
      where: { id: invoice.id },
      select: { totalMinor: true },
    });
    expect(String(after.totalMinor)).toBe("500");
  });

  it("refuses to add a line to an issued invoice", async () => {
    const invoice = await freshInvoice(SellerInvoiceStatus.ISSUED);

    await expect(
      prisma.sellerInvoiceLine.create({
        data: {
          invoiceId: invoice.id,
          description: "Slipped in afterwards",
          amountMinor: 100n,
        },
      }),
    ).rejects.toThrow(/INSERT is not allowed/);
  });

  it("refuses to change or remove a line of an issued invoice", async () => {
    const invoice = await freshInvoice(SellerInvoiceStatus.ISSUED);

    await expect(
      prisma.sellerInvoiceLine.updateMany({
        where: { invoiceId: invoice.id },
        data: { amountMinor: 1n },
      }),
    ).rejects.toThrow(/UPDATE is not allowed/);

    await expect(
      prisma.sellerInvoiceLine.deleteMany({ where: { invoiceId: invoice.id } }),
    ).rejects.toThrow(/DELETE is not allowed/);
  });

  it("refuses a total that is not its parts", async () => {
    // The arithmetic a seller checks first.
    await expect(
      freshInvoice(SellerInvoiceStatus.DRAFT).then((invoice) =>
        prisma.sellerInvoice.update({
          where: { id: invoice.id },
          data: { carriedForwardMinor: 100n },
        }),
      ),
    ).rejects.toThrow(/seller_invoices_total_adds_up/);
  });

  it("refuses a line worth nothing", async () => {
    const invoice = await freshInvoice(SellerInvoiceStatus.DRAFT);

    await expect(
      prisma.sellerInvoiceLine.create({
        data: {
          invoiceId: invoice.id,
          description: "Nothing",
          amountMinor: 0n,
        },
      }),
    ).rejects.toThrow(/seller_invoice_lines_amount_not_zero/);
  });

  it("refuses two invoices for the same store and period", async () => {
    const invoice = await freshInvoice(SellerInvoiceStatus.DRAFT);
    const existing = await prisma.sellerInvoice.findUniqueOrThrow({
      where: { id: invoice.id },
      select: { periodStart: true, periodEnd: true },
    });

    await expect(
      prisma.sellerInvoice.create({
        data: {
          profileId,
          storeId,
          number: `IT-${randomUUID().slice(0, 12)}`,
          currency: "PKR",
          periodStart: existing.periodStart,
          periodEnd: existing.periodEnd,
          subtotalMinor: 0n,
          carriedForwardMinor: 0n,
          totalMinor: 0n,
        },
      }),
    ).rejects.toThrow();
  });

  it("refuses a period that ends before it starts", async () => {
    await expect(
      prisma.sellerInvoice.create({
        data: {
          profileId,
          storeId,
          number: `IT-${randomUUID().slice(0, 12)}`,
          currency: "PKR",
          periodStart: PERIOD_END,
          periodEnd: PERIOD_START,
          subtotalMinor: 0n,
          carriedForwardMinor: 0n,
          totalMinor: 0n,
        },
      }),
    ).rejects.toThrow(/seller_invoices_period_ordered/);
  });

  it("refuses to delete a ledger transaction an invoice line states", async () => {
    // The line is the seller's evidence; the posting is what it points at.
    const account = await prisma.ledgerAccount.create({
      data: {
        code: "SELLER_RECEIVABLE",
        kind: "ASSET",
        normal: "DEBIT",
        currency: "PKR",
        storeId,
        name: "Receivable",
      },
      select: { id: true },
    });
    const other = await prisma.ledgerAccount.create({
      data: {
        code: "COMMISSION_REVENUE",
        kind: "REVENUE",
        normal: "CREDIT",
        currency: "PKR",
        name: "Commission",
      },
      select: { id: true },
    });
    const posting = await prisma.ledgerTransaction.create({
      data: {
        idempotencyKey: `it:invoice-link:${randomUUID()}`,
        kind: "COMMISSION_EARNED",
        description: "Platform fee on a delivered order",
        currency: "PKR",
        occurredAt: PERIOD_START,
        entries: {
          create: [
            { accountId: account.id, direction: "DEBIT", amountMinor: 100n },
            { accountId: other.id, direction: "CREDIT", amountMinor: 100n },
          ],
        },
      },
      select: { id: true },
    });

    const invoice = await freshInvoice(SellerInvoiceStatus.DRAFT);
    await prisma.sellerInvoiceLine.create({
      data: {
        invoiceId: invoice.id,
        description: "Platform fee on a delivered order",
        amountMinor: 100n,
        ledgerTransactionId: posting.id,
      },
    });

    await prisma.$executeRawUnsafe(
      'ALTER TABLE "ledger_transactions" DISABLE TRIGGER "ledger_transactions_immutable"',
    );
    await prisma.$executeRawUnsafe(
      'ALTER TABLE "ledger_entries" DISABLE TRIGGER "ledger_entries_immutable"',
    );
    try {
      await expect(
        prisma.ledgerTransaction.delete({ where: { id: posting.id } }),
      ).rejects.toThrow();
    } finally {
      // Clean up in an order the foreign keys allow: line, then posting.
      await prisma.sellerInvoiceLine.deleteMany({
        where: { ledgerTransactionId: posting.id },
      });
      await prisma.ledgerEntry.deleteMany({
        where: { transactionId: posting.id },
      });
      await prisma.ledgerTransaction.deleteMany({ where: { id: posting.id } });
      await prisma.ledgerAccount.deleteMany({
        where: { id: { in: [account.id, other.id] } },
      });
      await prisma.$executeRawUnsafe(
        'ALTER TABLE "ledger_entries" ENABLE TRIGGER "ledger_entries_immutable"',
      );
      await prisma.$executeRawUnsafe(
        'ALTER TABLE "ledger_transactions" ENABLE TRIGGER "ledger_transactions_immutable"',
      );
    }
  });
});
