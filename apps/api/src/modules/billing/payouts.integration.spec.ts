import { randomUUID } from "node:crypto";
import {
  BillingConsentKind,
  PrismaClient,
  SellerPayoutStatus,
} from "@prisma/client";

/**
 * Proves what the payout, consent and audit tables refuse.
 *
 * The one that matters most is `seller_payouts_paid_is_confirmed`. The brief
 * is emphatic that a seller must never be marked paid because a payout request
 * was accepted, and a rule like that is worth nothing in TypeScript alone: one
 * stray `update` and a seller is chasing money the books say already left.
 *
 * Skipped without a DATABASE_URL so the suite still runs on a machine with no
 * database. It is not skipped quietly: the console says why.
 */
const databaseUrl = process.env.DATABASE_URL;
const describeWithDatabase = databaseUrl ? describe : describe.skip;

if (!databaseUrl)
  console.warn(
    "payouts.integration.spec: no DATABASE_URL, skipping the database-enforced guarantees",
  );

describeWithDatabase("payout, consent and event tables", () => {
  jest.setTimeout(60_000);

  let prisma: PrismaClient;
  const userId = randomUUID();
  let storeId: string;
  let profileId: string;

  beforeAll(async () => {
    prisma = new PrismaClient();
    const user = await prisma.user.create({
      data: {
        id: userId,
        firstName: "Payout",
        lastName: "Fixture",
        sellerProfile: {
          create: {
            displayName: "Payout fixture",
            stores: {
              create: { name: "Payout fixture", slug: `it-${userId}` },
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
      data: { storeId, legalName: "Payout fixture" },
      select: { id: true },
    });
    profileId = profile.id;
  });

  afterAll(async () => {
    // Billing events refuse deletion, so the guard comes off for the sweep.
    await prisma.$executeRawUnsafe(
      'ALTER TABLE "billing_events" DISABLE TRIGGER "billing_events_append_only"',
    );
    try {
      await prisma.billingEvent.deleteMany({ where: { storeId } });
      await prisma.sellerPayout.deleteMany({ where: { storeId } });
      await prisma.user.deleteMany({ where: { id: userId } });

      await prisma.$executeRawUnsafe(
        'ALTER TABLE "ledger_transactions" DISABLE TRIGGER "ledger_transactions_immutable"',
      );
      await prisma.$executeRawUnsafe(
        'ALTER TABLE "ledger_entries" DISABLE TRIGGER "ledger_entries_immutable"',
      );
      const mine = await prisma.ledgerTransaction.findMany({
        where: { idempotencyKey: { startsWith: "it:payout:" } },
        select: { id: true },
      });
      const ids = mine.map((row) => row.id);
      await prisma.ledgerEntry.deleteMany({
        where: { transactionId: { in: ids } },
      });
      await prisma.ledgerTransaction.deleteMany({ where: { id: { in: ids } } });
      await prisma.ledgerAccount.deleteMany({
        where: { entries: { none: {} } },
      });
      await prisma.$executeRawUnsafe(
        'ALTER TABLE "ledger_entries" ENABLE TRIGGER "ledger_entries_immutable"',
      );
      await prisma.$executeRawUnsafe(
        'ALTER TABLE "ledger_transactions" ENABLE TRIGGER "ledger_transactions_immutable"',
      );
    } finally {
      await prisma.$executeRawUnsafe(
        'ALTER TABLE "billing_events" ENABLE TRIGGER "billing_events_append_only"',
      );
      await prisma.$disconnect();
    }
  });

  async function payout(over: Record<string, unknown> = {}) {
    return prisma.sellerPayout.create({
      data: {
        profileId,
        storeId,
        reference: `IT-PO-${randomUUID().slice(0, 12)}`,
        currency: "PKR",
        amountMinor: 50_000n,
        ...over,
      },
      select: { id: true, reference: true },
    });
  }

  /** A balanced posting, so a payout can legitimately point at one. */
  async function posting() {
    const debit = await prisma.ledgerAccount.create({
      data: {
        code: "SELLER_SETTLEMENT_CLEARING",
        kind: "LIABILITY",
        normal: "CREDIT",
        currency: "PKR",
        storeId: randomUUID(),
        name: "Clearing",
      },
      select: { id: true },
    });
    const credit = await prisma.ledgerAccount.create({
      data: {
        code: "SELLER_PAYABLE",
        kind: "LIABILITY",
        normal: "CREDIT",
        currency: "PKR",
        storeId: randomUUID(),
        name: "Payable",
      },
      select: { id: true },
    });

    return prisma.ledgerTransaction.create({
      data: {
        idempotencyKey: `it:payout:${randomUUID()}`,
        kind: "PAYOUT_INSTRUCTED",
        description: "Payout instructed to seller",
        currency: "PKR",
        occurredAt: new Date(),
        entries: {
          create: [
            { accountId: debit.id, direction: "DEBIT", amountMinor: 100n },
            { accountId: credit.id, direction: "CREDIT", amountMinor: 100n },
          ],
        },
      },
      select: { id: true },
    });
  }

  describe("seller_payouts", () => {
    it("refuses a payout of nothing", async () => {
      await expect(payout({ amountMinor: 0n })).rejects.toThrow(
        /seller_payouts_amount_positive/,
      );
    });

    it("refuses PAID without a provider reference", async () => {
      // The brief's rule, in the one place it cannot be bypassed: an accepted
      // instruction is not a payment.
      const row = await payout();
      const recorded = await posting();

      await expect(
        prisma.sellerPayout.update({
          where: { id: row.id },
          data: {
            status: SellerPayoutStatus.PAID,
            confirmedAt: new Date(),
            paidTransactionId: recorded.id,
          },
        }),
      ).rejects.toThrow(/seller_payouts_paid_is_confirmed/);
    });

    it("refuses PAID without a posting behind it", async () => {
      const row = await payout();

      await expect(
        prisma.sellerPayout.update({
          where: { id: row.id },
          data: {
            status: SellerPayoutStatus.PAID,
            confirmedAt: new Date(),
            providerReference: "provider-ref-1",
          },
        }),
      ).rejects.toThrow(/seller_payouts_paid_is_confirmed/);
    });

    it("refuses INSTRUCTED without the clearing posting", async () => {
      const row = await payout();

      await expect(
        prisma.sellerPayout.update({
          where: { id: row.id },
          data: {
            status: SellerPayoutStatus.INSTRUCTED,
            instructedAt: new Date(),
          },
        }),
      ).rejects.toThrow(/seller_payouts_instructed_is_cleared/);
    });

    it("refuses FAILED with no reason", async () => {
      const row = await payout();

      await expect(
        prisma.sellerPayout.update({
          where: { id: row.id },
          data: { status: SellerPayoutStatus.FAILED, failedAt: new Date() },
        }),
      ).rejects.toThrow(/seller_payouts_failed_has_reason/);
    });

    it("refuses a payout that is both paid and failed", async () => {
      const row = await payout();

      await expect(
        prisma.sellerPayout.update({
          where: { id: row.id },
          data: { confirmedAt: new Date(), failedAt: new Date() },
        }),
      ).rejects.toThrow(/seller_payouts_one_outcome/);
    });

    it("refuses to restate a paid payout", async () => {
      const row = await payout();
      const clearing = await posting();
      const paid = await posting();

      await prisma.sellerPayout.update({
        where: { id: row.id },
        data: {
          status: SellerPayoutStatus.INSTRUCTED,
          instructedAt: new Date(),
          clearingTransactionId: clearing.id,
        },
      });
      await prisma.sellerPayout.update({
        where: { id: row.id },
        data: {
          status: SellerPayoutStatus.PAID,
          confirmedAt: new Date(),
          providerReference: "provider-ref-1",
          paidTransactionId: paid.id,
        },
      });

      await expect(
        prisma.$executeRawUnsafe(
          'UPDATE "seller_payouts" SET "amountMinor" = 1 WHERE "id" = $1::uuid',
          row.id,
        ),
      ).rejects.toThrow(/has been paid/);
    });

    it("refuses the same reference twice", async () => {
      const first = await payout();
      await expect(payout({ reference: first.reference })).rejects.toThrow();
    });
  });

  describe("saved_payment_methods", () => {
    const method = (over: Record<string, unknown> = {}) =>
      prisma.savedPaymentMethod.create({
        data: {
          profileId,
          storeId,
          provider: "test",
          providerMethodId: `tok-${randomUUID().slice(0, 12)}`,
          ...over,
        },
        select: { id: true },
      });

    afterEach(async () => {
      await prisma.savedPaymentMethod.deleteMany({ where: { storeId } });
    });

    it("refuses a whole card number in last4", async () => {
      // Caught by the column width before the CHECK is even reached, which is
      // the point: a column that could hold sixteen digits would one day hold
      // sixteen digits.
      await expect(method({ last4: "4242424242424242" })).rejects.toThrow();
    });

    it("refuses a non-numeric last4", async () => {
      await expect(method({ last4: "42x2" })).rejects.toThrow(
        /last4_is_four_digits/,
      );
    });

    it("refuses an impossible expiry month", async () => {
      await expect(method({ expiryMonth: 13 })).rejects.toThrow(/expiry_sane/);
    });

    it("refuses two default instruments for one store", async () => {
      await method({ isDefault: true });
      await expect(method({ isDefault: true })).rejects.toThrow();
    });

    it("refuses REVOKED with no date", async () => {
      const row = await method();
      await expect(
        prisma.savedPaymentMethod.update({
          where: { id: row.id },
          data: { status: "REVOKED" },
        }),
      ).rejects.toThrow(/revoked_has_date/);
    });
  });

  describe("billing_consents", () => {
    const accept = (over: Record<string, unknown> = {}) =>
      prisma.billingConsent.create({
        data: {
          profileId,
          storeId,
          kind: BillingConsentKind.FEE_SCHEDULE,
          documentVersion: "2026-12",
          acceptedAt: new Date("2026-12-01T00:00:00.000Z"),
          ...over,
        },
        select: { id: true },
      });

    afterEach(async () => {
      await prisma.billingConsent.deleteMany({ where: { storeId } });
    });

    it("refuses a withdrawal dated before the agreement", async () => {
      await expect(
        accept({ withdrawnAt: new Date("2026-11-01T00:00:00.000Z") }),
      ).rejects.toThrow(/withdrawn_after_accepted/);
    });

    it("refuses to restate what was agreed", async () => {
      // Consent is evidence. Editing the version turns it into a claim.
      const row = await accept();

      await expect(
        prisma.billingConsent.update({
          where: { id: row.id },
          data: { documentVersion: "2025-01" },
        }),
      ).rejects.toThrow(/cannot be restated/);
    });

    it("still lets consent be withdrawn", async () => {
      const row = await accept();

      await prisma.billingConsent.update({
        where: { id: row.id },
        data: { withdrawnAt: new Date("2026-12-20T00:00:00.000Z") },
      });

      const after = await prisma.billingConsent.findUniqueOrThrow({
        where: { id: row.id },
        select: { withdrawnAt: true },
      });
      expect(after.withdrawnAt).not.toBeNull();
    });
  });

  describe("billing_events", () => {
    const log = () =>
      prisma.billingEvent.create({
        data: {
          storeId,
          kind: "INVOICE_ISSUED",
          occurredAt: new Date("2026-12-22T00:00:00.000Z"),
          payload: { number: "INV-1" },
        },
        select: { id: true },
      });

    it("refuses to delete an event", async () => {
      // A billing history that can be edited is not a history.
      const row = await log();
      await expect(
        prisma.billingEvent.delete({ where: { id: row.id } }),
      ).rejects.toThrow(/append-only/);
    });

    it("refuses to change what happened", async () => {
      const row = await log();
      await expect(
        prisma.billingEvent.update({
          where: { id: row.id },
          data: { kind: "PAYMENT_CONFIRMED" },
        }),
      ).rejects.toThrow(/only notifiedAt may change/);
    });

    it("refuses to rewrite the payload", async () => {
      const row = await log();
      await expect(
        prisma.billingEvent.update({
          where: { id: row.id },
          data: { payload: { number: "INV-2" } },
        }),
      ).rejects.toThrow(/only notifiedAt may change/);
    });

    it("lets notifiedAt be set, because that is not what happened", async () => {
      const row = await log();

      await prisma.billingEvent.update({
        where: { id: row.id },
        data: { notifiedAt: new Date() },
      });

      const after = await prisma.billingEvent.findUniqueOrThrow({
        where: { id: row.id },
        select: { notifiedAt: true },
      });
      expect(after.notifiedAt).not.toBeNull();
    });
  });
});
