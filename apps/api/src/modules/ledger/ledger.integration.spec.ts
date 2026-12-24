import { randomUUID } from "node:crypto";
import { LedgerDirection, PrismaClient } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { LedgerService } from "./ledger.service";

/**
 * Jest reports a failed assertion by JSON-stringifying it back to its parent,
 * and that throws on a bigint, which turns any failing comparison into
 * "Do not know how to serialize a BigInt" with no sign of what went wrong.
 * Amounts are therefore compared as strings. The values under test are still
 * bigints; only the assertion is a string.
 */
const minor = (value: bigint | null | undefined): string => String(value);

/**
 * Proves the guarantees that only the database can make.
 *
 * The unit tests check what the posting service refuses. These check what the
 * *table* refuses, which is the part that matters: a service-level guard is
 * bypassed by one stray `prisma.ledgerEntry.update`, by a migration, or by a
 * single psql session. Each of these runs raw SQL on purpose, going around the
 * service exactly the way a mistake or an attack would.
 *
 * Skipped without a DATABASE_URL so the suite still runs on a machine with no
 * database. It is not skipped quietly: the console says why.
 */
const databaseUrl = process.env.DATABASE_URL;
const describeWithDatabase = databaseUrl ? describe : describe.skip;

if (!databaseUrl)
  console.warn(
    "ledger.integration.spec: no DATABASE_URL, skipping the database-enforced guarantees",
  );

describeWithDatabase("ledger tables", () => {
  // The database is remote, so a posting is a network round trip or several.
  jest.setTimeout(60_000);

  // Connected in beforeAll rather than here, because Jest runs the body of a
  // skipped describe: building a client at this point would open a connection
  // on a machine that has no database and then never close it.
  let prisma: PrismaClient;
  let service: LedgerService;

  beforeAll(() => {
    prisma = new PrismaClient();
    service = new LedgerService(prisma as unknown as PrismaService);
  });
  const currency = "PKR";
  const stores: string[] = [];

  /**
   * A store nobody else in this file touches.
   *
   * A balance is the sum of every entry on an account, so a test that asserts
   * an absolute balance has to own the account outright. Sharing one store
   * between tests made this file order-dependent.
   */
  const freshStore = () => {
    const id = randomUUID();
    stores.push(id);
    return id;
  };

  /**
   * Every key this file writes starts with this, so a run that crashed before
   * its own cleanup is swept by the next one instead of leaving debris behind
   * for someone to find later and wonder about.
   */
  const KEY_PREFIX = "it:";

  afterAll(async () => {
    // Immutability means these cannot be deleted through the triggers, so the
    // triggers are dropped for the length of the cleanup and put straight back.
    await prisma.$executeRawUnsafe(
      'ALTER TABLE "ledger_entries" DISABLE TRIGGER "ledger_entries_immutable"',
    );
    await prisma.$executeRawUnsafe(
      'ALTER TABLE "ledger_transactions" DISABLE TRIGGER "ledger_transactions_immutable"',
    );
    try {
      const mine = await prisma.ledgerTransaction.findMany({
        where: {
          OR: [
            { idempotencyKey: { startsWith: KEY_PREFIX } },
            { reverses: { idempotencyKey: { startsWith: KEY_PREFIX } } },
          ],
        },
        select: { id: true },
      });
      const ids = mine.map((row) => row.id);

      await prisma.ledgerEntry.deleteMany({
        where: { transactionId: { in: ids } },
      });
      // Reversals point at what they reversed, so they go before their target.
      await prisma.ledgerTransaction.deleteMany({
        where: { id: { in: ids }, reversesId: { not: null } },
      });
      await prisma.ledgerTransaction.deleteMany({ where: { id: { in: ids } } });

      // A seller-scoped account whose store does not exist is test debris by
      // definition: a real store always has a row.
      await prisma.$executeRawUnsafe(
        `DELETE FROM "ledger_accounts" a
          WHERE a."storeId" IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM "stores" s WHERE s."id" = a."storeId")
            AND NOT EXISTS (SELECT 1 FROM "ledger_entries" e WHERE e."accountId" = a."id")`,
      );
      // The platform accounts this file created, only if nothing is left on them.
      await prisma.$executeRawUnsafe(
        `DELETE FROM "ledger_accounts" a
          WHERE a."storeId" IS NULL
            AND NOT EXISTS (SELECT 1 FROM "ledger_entries" e WHERE e."accountId" = a."id")`,
      );
    } finally {
      await prisma.$executeRawUnsafe(
        'ALTER TABLE "ledger_entries" ENABLE TRIGGER "ledger_entries_immutable"',
      );
      await prisma.$executeRawUnsafe(
        'ALTER TABLE "ledger_transactions" ENABLE TRIGGER "ledger_transactions_immutable"',
      );
      await prisma.$disconnect();
    }
  });

  async function book(storeId?: string) {
    const receivable = await service.ensureAccount({
      code: "SELLER_RECEIVABLE",
      currency,
      storeId: storeId ?? freshStore(),
    });
    const commission = await service.ensureAccount({
      code: "COMMISSION_REVENUE",
      currency,
    });
    return { receivable, commission };
  }

  async function postCommission(
    key: string,
    amountMinor: bigint,
    storeId?: string,
  ) {
    const { receivable, commission } = await book(storeId);
    const posted = await service.post({
      idempotencyKey: key,
      kind: "COMMISSION_EARNED",
      currency,
      occurredAt: new Date(),
      description: "Commission on a delivered seller order",
      lines: [
        {
          accountId: receivable.id,
          direction: LedgerDirection.DEBIT,
          amountMinor,
        },
        {
          accountId: commission.id,
          direction: LedgerDirection.CREDIT,
          amountMinor,
        },
      ],
    });
    return { posted, receivable, commission };
  }

  it("accepts a balanced posting", async () => {
    const { posted } = await postCommission(
      `it:balanced:${randomUUID()}`,
      100n,
    );
    expect(posted.entries).toHaveLength(2);
  });

  it("refuses an unbalanced transaction even when the service is bypassed", async () => {
    const { receivable } = await book();
    const transactionId = randomUUID();

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(
          `INSERT INTO "ledger_transactions"
             ("id", "idempotencyKey", "kind", "currency", "occurredAt", "description")
           VALUES ($1::uuid, $2, 'RAW', $3, NOW(), 'bypassing the service')`,
          transactionId,
          `it:raw-unbalanced:${transactionId}`,
          currency,
        );
        await tx.$executeRawUnsafe(
          `INSERT INTO "ledger_entries"
             ("id", "transactionId", "accountId", "direction", "amountMinor")
           VALUES (gen_random_uuid(), $1::uuid, $2::uuid, 'DEBIT', 100)`,
          transactionId,
          receivable.id,
        );
      }),
    ).rejects.toThrow(/does not balance|needs at least two/);

    // And nothing of it survived.
    expect(
      await prisma.ledgerTransaction.findUnique({
        where: { id: transactionId },
      }),
    ).toBeNull();
  });

  it("refuses a negative amount", async () => {
    const { receivable, commission } = await book();
    const transactionId = randomUUID();

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(
          `INSERT INTO "ledger_transactions"
             ("id", "idempotencyKey", "kind", "currency", "occurredAt", "description")
           VALUES ($1::uuid, $2, 'RAW', $3, NOW(), 'negative amount')`,
          transactionId,
          `it:raw-negative:${transactionId}`,
          currency,
        );
        await tx.$executeRawUnsafe(
          `INSERT INTO "ledger_entries"
             ("id", "transactionId", "accountId", "direction", "amountMinor")
           VALUES (gen_random_uuid(), $1::uuid, $2::uuid, 'DEBIT', -100),
                  (gen_random_uuid(), $1::uuid, $3::uuid, 'CREDIT', -100)`,
          transactionId,
          receivable.id,
          commission.id,
        );
      }),
    ).rejects.toThrow(/ledger_entries_amount_positive/);
  });

  it("refuses a one-sided transaction", async () => {
    const { receivable, commission } = await book();
    const transactionId = randomUUID();

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(
          `INSERT INTO "ledger_transactions"
             ("id", "idempotencyKey", "kind", "currency", "occurredAt", "description")
           VALUES ($1::uuid, $2, 'RAW', $3, NOW(), 'two debits, no credit')`,
          transactionId,
          `it:raw-one-sided:${transactionId}`,
          currency,
        );
        await tx.$executeRawUnsafe(
          `INSERT INTO "ledger_entries"
             ("id", "transactionId", "accountId", "direction", "amountMinor")
           VALUES (gen_random_uuid(), $1::uuid, $2::uuid, 'DEBIT', 100),
                  (gen_random_uuid(), $1::uuid, $3::uuid, 'DEBIT', 100)`,
          transactionId,
          receivable.id,
          commission.id,
        );
      }),
    ).rejects.toThrow(/does not balance/);
  });

  it("refuses to update a posted entry", async () => {
    const { posted } = await postCommission(
      `it:immutable:${randomUUID()}`,
      100n,
    );
    await expect(
      prisma.$executeRawUnsafe(
        `UPDATE "ledger_entries" SET "amountMinor" = 1 WHERE "transactionId" = $1::uuid`,
        posted.id,
      ),
    ).rejects.toThrow(/immutable/);
  });

  it("refuses to delete a posted entry", async () => {
    const { posted } = await postCommission(
      `it:no-delete-entry:${randomUUID()}`,
      100n,
    );
    await expect(
      prisma.$executeRawUnsafe(
        `DELETE FROM "ledger_entries" WHERE "transactionId" = $1::uuid`,
        posted.id,
      ),
    ).rejects.toThrow(/immutable/);
  });

  it("refuses to update or delete a posted transaction", async () => {
    const { posted } = await postCommission(
      `it:no-edit-transaction:${randomUUID()}`,
      100n,
    );
    await expect(
      prisma.$executeRawUnsafe(
        `UPDATE "ledger_transactions" SET "description" = 'rewritten' WHERE "id" = $1::uuid`,
        posted.id,
      ),
    ).rejects.toThrow(/immutable/);
    await expect(
      prisma.$executeRawUnsafe(
        `DELETE FROM "ledger_transactions" WHERE "id" = $1::uuid`,
        posted.id,
      ),
    ).rejects.toThrow(/immutable/);
  });

  it("refuses to post an account of one currency into a transaction of another", async () => {
    const { receivable } = await book();
    const usdCommission = await service.ensureAccount({
      code: "COMMISSION_REVENUE",
      currency: "USD",
    });
    const transactionId = randomUUID();

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(
          `INSERT INTO "ledger_transactions"
             ("id", "idempotencyKey", "kind", "currency", "occurredAt", "description")
           VALUES ($1::uuid, $2, 'RAW', 'PKR', NOW(), 'mixed currency')`,
          transactionId,
          `it:raw-currency:${transactionId}`,
        );
        await tx.$executeRawUnsafe(
          `INSERT INTO "ledger_entries"
             ("id", "transactionId", "accountId", "direction", "amountMinor")
           VALUES (gen_random_uuid(), $1::uuid, $2::uuid, 'DEBIT', 100),
                  (gen_random_uuid(), $1::uuid, $3::uuid, 'CREDIT', 100)`,
          transactionId,
          receivable.id,
          usdCommission.id,
        );
      }),
    ).rejects.toThrow(/USD account into a PKR transaction/);
  });

  it("posts a repeated idempotency key exactly once", async () => {
    const key = `it:idempotent:${randomUUID()}`;
    const { posted } = await postCommission(key, 100n);
    const replay = await postCommission(key, 100n);
    expect(replay.posted.id).toBe(posted.id);

    const count = await prisma.ledgerTransaction.count({
      where: { idempotencyKey: key },
    });
    expect(count).toBe(1);
  });

  it("derives a balance from the entries and nets a reversal to zero", async () => {
    const { posted, receivable } = await postCommission(
      `it:reversal:${randomUUID()}`,
      750n,
      freshStore(),
    );

    const owed = await service.balance(receivable.id);
    expect(minor(owed.balanceMinor)).toBe("750");

    await service.reverse({
      transactionId: posted.id,
      idempotencyKey: `it:reversal-undo:${posted.id}`,
      reason: "Order was returned after delivery",
    });

    const after = await service.balance(receivable.id);
    expect(minor(after.balanceMinor)).toBe("0");
    // The original is still there. The history records the mistake and the fix.
    expect(
      await prisma.ledgerTransaction.findUnique({ where: { id: posted.id } }),
    ).not.toBeNull();
  });

  it("keeps the whole book in balance", async () => {
    const trial = await service.trialBalance(currency);
    expect(trial.balanced).toBe(true);
  });
});
