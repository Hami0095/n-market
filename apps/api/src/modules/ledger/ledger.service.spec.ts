import { LedgerAccountKind, LedgerDirection, Prisma } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { LedgerAccountScopeError, LedgerService } from "./ledger.service";
import { UnbalancedPostingError } from "./posting";

/**
 * Jest reports a failed assertion by JSON-stringifying it back to its parent,
 * and that throws on a bigint, which turns any failing comparison into
 * "Do not know how to serialize a BigInt" with no sign of what went wrong.
 * Amounts are therefore compared as strings. The values under test are still
 * bigints; only the assertion is a string.
 */
const minor = (value: bigint | null | undefined): string => String(value);

type Row = Record<string, unknown>;

/**
 * An in-memory stand-in for the three ledger tables.
 *
 * It models the behaviour the posting service depends on and nothing else:
 * the unique keys, and a `$transaction` that discards its writes when the
 * callback throws. The database triggers are not simulated here — pretending
 * to enforce them in a fake would prove nothing about the real table, so they
 * are tested against Postgres in ledger.integration.spec.ts instead.
 */
function fakePrisma() {
  const accounts: Row[] = [];
  const transactions: Row[] = [];
  const entries: Row[] = [];
  let nextId = 0;
  const id = () => `id-${++nextId}`;
  /** Set to make the entry insert fail after the transaction row is written. */
  const faults = { entryInsert: false };
  /**
   * Unique keys claimed by any in-flight or committed transaction.
   *
   * A unique index is not scoped to the transaction holding it: the second
   * writer of a key blocks and then fails, even though the first has not
   * committed yet. Drafts alone cannot model that, because two concurrent
   * drafts cannot see each other. Claims are released if the transaction that
   * made them rolls back.
   */
  const claimed: string[] = [];

  /**
   * Postgres makes the second writer of a key wait for the first to finish
   * before failing it, which is why the loser can then read the winner's row.
   * Without this wait the fake would fail the loser while the winner's write
   * is still invisible, and the retry would find nothing.
   */
  const awaitHolder = async (predicate: () => boolean) => {
    for (let attempt = 0; attempt < 50 && !predicate(); attempt += 1)
      await new Promise((resolve) => setImmediate(resolve));
  };

  const uniqueViolation = (target: string) =>
    new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
      code: "P2002",
      clientVersion: "test",
      meta: { target },
    });

  const store = (
    accountRows: Row[],
    transactionRows: Row[],
    entryRows: Row[],
  ) => ({
    ledgerAccount: {
      findFirst: async ({ where }: { where: Row }) =>
        accountRows.find((row) =>
          Object.entries(where).every(([k, v]) => row[k] === v),
        ) ?? null,
      findUniqueOrThrow: async ({ where }: { where: { id: string } }) => {
        const found = accountRows.find((row) => row.id === where.id);
        if (!found) throw new Error("no such account");
        return found;
      },
      create: async ({ data }: { data: Row }) => {
        if (
          accountRows.some(
            (row) =>
              row.code === data.code &&
              row.currency === data.currency &&
              row.storeId === data.storeId,
          )
        )
          throw uniqueViolation("ledger_accounts_code_currency_storeId_key");
        const row = { id: id(), createdAt: new Date(), ...data };
        accountRows.push(row);
        return row;
      },
    },
    ledgerTransaction: {
      findUnique: async ({ where }: { where: { idempotencyKey: string } }) => {
        const found = transactionRows.find(
          (row) => row.idempotencyKey === where.idempotencyKey,
        );
        return found
          ? {
              ...found,
              entries: entryRows.filter((e) => e.transactionId === found.id),
            }
          : null;
      },
      findUniqueOrThrow: async ({ where }: { where: { id: string } }) => {
        const found = transactionRows.find((row) => row.id === where.id);
        if (!found) throw new Error("no such transaction");
        const reversedBy = transactionRows.find(
          (row) => row.reversesId === found.id,
        );
        return {
          ...found,
          entries: entryRows.filter((e) => e.transactionId === found.id),
          reversedBy: reversedBy
            ? {
                ...reversedBy,
                entries: entryRows.filter(
                  (e) => e.transactionId === reversedBy.id,
                ),
              }
            : null,
        };
      },
      create: async ({ data }: { data: Row }) => {
        const keyClaim = `key:${String(data.idempotencyKey)}`;
        if (claimed.includes(keyClaim)) {
          await awaitHolder(() =>
            transactions.some(
              (row) => row.idempotencyKey === data.idempotencyKey,
            ),
          );
          throw uniqueViolation("ledger_transactions_idempotencyKey_key");
        }
        claimed.push(keyClaim);

        if (data.reversesId !== null && data.reversesId !== undefined) {
          const reversalClaim = `reverses:${String(data.reversesId)}`;
          if (claimed.includes(reversalClaim)) {
            await awaitHolder(() =>
              transactions.some((row) => row.reversesId === data.reversesId),
            );
            throw uniqueViolation("ledger_transactions_reversesId_key");
          }
          claimed.push(reversalClaim);
        }
        const row = { id: id(), postedAt: new Date(), ...data };
        transactionRows.push(row);
        return row;
      },
    },
    ledgerEntry: {
      createMany: async ({ data }: { data: Row[] }) => {
        if (faults.entryInsert) throw new Error("connection lost");
        for (const entry of data)
          entryRows.push({ id: id(), createdAt: new Date(), ...entry });
        return { count: data.length };
      },
      findMany: async ({ where }: { where: { transactionId: string } }) =>
        entryRows.filter((e) => e.transactionId === where.transactionId),
      groupBy: async ({ where }: { where: Row }) => {
        const matching = entryRows.filter((e) =>
          where.accountId ? e.accountId === where.accountId : true,
        );
        return [LedgerDirection.DEBIT, LedgerDirection.CREDIT]
          .map((direction) => ({
            direction,
            _sum: {
              amountMinor: matching
                .filter((e) => e.direction === direction)
                .reduce((total, e) => total + (e.amountMinor as bigint), 0n),
            },
          }))
          .filter((row) => row._sum.amountMinor !== 0n);
      },
    },
  });

  const client = {
    ...store(accounts, transactions, entries),
    $transaction: async (callback: (tx: unknown) => Promise<unknown>) => {
      // Writes land in copies; they are only merged back on success, so a
      // throw leaves the book exactly as it was.
      const draftAccounts = [...accounts];
      const draftTransactions = [...transactions];
      const draftEntries = [...entries];
      const claimMark = claimed.length;
      let result: unknown;
      try {
        result = await callback(
          store(draftAccounts, draftTransactions, draftEntries),
        );
      } catch (error) {
        claimed.length = claimMark;
        throw error;
      }
      accounts.splice(0, accounts.length, ...draftAccounts);
      transactions.splice(0, transactions.length, ...draftTransactions);
      entries.splice(0, entries.length, ...draftEntries);
      return result;
    },
    rows: { accounts, transactions, entries },
    faults,
  };

  return client;
}

type Fake = ReturnType<typeof fakePrisma>;

function makeService(prisma: Fake) {
  return new LedgerService(prisma as unknown as PrismaService);
}

const STORE = "11111111-1111-1111-1111-111111111111";

async function sellerBook(service: LedgerService) {
  const receivable = await service.ensureAccount({
    code: "SELLER_RECEIVABLE",
    currency: "PKR",
    storeId: STORE,
  });
  const commission = await service.ensureAccount({
    code: "COMMISSION_REVENUE",
    currency: "PKR",
  });
  return { receivable, commission };
}

describe("LedgerService.ensureAccount", () => {
  it("creates an account with the normal direction its code implies", async () => {
    const service = makeService(fakePrisma());
    const account = await service.ensureAccount({
      code: "SELLER_PAYABLE",
      currency: "pkr",
      storeId: STORE,
    });
    expect(account.kind).toBe(LedgerAccountKind.LIABILITY);
    expect(account.normal).toBe(LedgerDirection.CREDIT);
    expect(account.currency).toBe("PKR");
  });

  it("returns the same account twice instead of creating a second", async () => {
    const prisma = fakePrisma();
    const service = makeService(prisma);
    const first = await service.ensureAccount({
      code: "SELLER_RECEIVABLE",
      currency: "PKR",
      storeId: STORE,
    });
    const second = await service.ensureAccount({
      code: "SELLER_RECEIVABLE",
      currency: "PKR",
      storeId: STORE,
    });
    expect(second.id).toBe(first.id);
    expect(prisma.rows.accounts).toHaveLength(1);
  });

  it("keeps one account per store, not one shared between them", async () => {
    const prisma = fakePrisma();
    const service = makeService(prisma);
    const mine = await service.ensureAccount({
      code: "SELLER_RECEIVABLE",
      currency: "PKR",
      storeId: STORE,
    });
    const theirs = await service.ensureAccount({
      code: "SELLER_RECEIVABLE",
      currency: "PKR",
      storeId: "22222222-2222-2222-2222-222222222222",
    });
    expect(theirs.id).not.toBe(mine.id);
  });

  it("refuses a per-seller account with no store", async () => {
    const service = makeService(fakePrisma());
    await expect(
      service.ensureAccount({ code: "SELLER_RECEIVABLE", currency: "PKR" }),
    ).rejects.toThrow(LedgerAccountScopeError);
  });

  it("refuses to scope a platform account to a store", async () => {
    const service = makeService(fakePrisma());
    await expect(
      service.ensureAccount({
        code: "COMMISSION_REVENUE",
        currency: "PKR",
        storeId: STORE,
      }),
    ).rejects.toThrow("must not be scoped to a store");
  });

  it("re-reads the winner's row when it loses a creation race", async () => {
    const prisma = fakePrisma();
    const service = makeService(prisma);
    const [a, b] = await Promise.all([
      service.ensureAccount({
        code: "SELLER_RECEIVABLE",
        currency: "PKR",
        storeId: STORE,
      }),
      service.ensureAccount({
        code: "SELLER_RECEIVABLE",
        currency: "PKR",
        storeId: STORE,
      }),
    ]);
    expect(a.id).toBe(b.id);
    expect(prisma.rows.accounts).toHaveLength(1);
  });
});

describe("LedgerService.post", () => {
  it("writes a balanced transaction and its entries", async () => {
    const prisma = fakePrisma();
    const service = makeService(prisma);
    const { receivable, commission } = await sellerBook(service);

    const posted = await service.post({
      idempotencyKey: "commission:seller-order-1",
      kind: "COMMISSION_EARNED",
      currency: "PKR",
      occurredAt: new Date("2026-12-24T00:00:00.000Z"),
      description: "Commission on delivered seller order",
      lines: [
        {
          accountId: receivable.id,
          direction: LedgerDirection.DEBIT,
          amountMinor: 100n,
        },
        {
          accountId: commission.id,
          direction: LedgerDirection.CREDIT,
          amountMinor: 100n,
        },
      ],
    });

    expect(posted.entries).toHaveLength(2);
    expect(prisma.rows.transactions).toHaveLength(1);
    expect(prisma.rows.entries).toHaveLength(2);
  });

  it("refuses an unbalanced posting before it reaches the database", async () => {
    const prisma = fakePrisma();
    const service = makeService(prisma);
    const { receivable, commission } = await sellerBook(service);

    await expect(
      service.post({
        idempotencyKey: "bad",
        kind: "COMMISSION_EARNED",
        currency: "PKR",
        occurredAt: new Date(),
        description: "off by one paisa",
        lines: [
          {
            accountId: receivable.id,
            direction: LedgerDirection.DEBIT,
            amountMinor: 100n,
          },
          {
            accountId: commission.id,
            direction: LedgerDirection.CREDIT,
            amountMinor: 99n,
          },
        ],
      }),
    ).rejects.toThrow(UnbalancedPostingError);

    expect(prisma.rows.transactions).toHaveLength(0);
    expect(prisma.rows.entries).toHaveLength(0);
  });

  it("returns the first transaction when the same key is posted again", async () => {
    const prisma = fakePrisma();
    const service = makeService(prisma);
    const { receivable, commission } = await sellerBook(service);

    const request = {
      idempotencyKey: "commission:seller-order-1",
      kind: "COMMISSION_EARNED",
      currency: "PKR",
      occurredAt: new Date("2026-12-24T00:00:00.000Z"),
      description: "Commission on delivered seller order",
      lines: [
        {
          accountId: receivable.id,
          direction: LedgerDirection.DEBIT,
          amountMinor: 100n,
        },
        {
          accountId: commission.id,
          direction: LedgerDirection.CREDIT,
          amountMinor: 100n,
        },
      ],
    };

    const first = await service.post(request);
    const replay = await service.post(request);

    expect(replay.id).toBe(first.id);
    expect(prisma.rows.transactions).toHaveLength(1);
    expect(prisma.rows.entries).toHaveLength(2);
  });

  it("posts once when the same key arrives twice at the same moment", async () => {
    const prisma = fakePrisma();
    const service = makeService(prisma);
    const { receivable, commission } = await sellerBook(service);

    const request = {
      idempotencyKey: "commission:seller-order-1",
      kind: "COMMISSION_EARNED",
      currency: "PKR",
      occurredAt: new Date("2026-12-24T00:00:00.000Z"),
      description: "Commission on delivered seller order",
      lines: [
        {
          accountId: receivable.id,
          direction: LedgerDirection.DEBIT,
          amountMinor: 100n,
        },
        {
          accountId: commission.id,
          direction: LedgerDirection.CREDIT,
          amountMinor: 100n,
        },
      ],
    };

    const [a, b] = await Promise.all([
      service.post(request),
      service.post(request),
    ]);

    expect(a.id).toBe(b.id);
    expect(prisma.rows.transactions).toHaveLength(1);
    expect(prisma.rows.entries).toHaveLength(2);
  });

  it("leaves nothing behind when the posting transaction fails part-way", async () => {
    const prisma = fakePrisma();
    const service = makeService(prisma);
    const { receivable, commission } = await sellerBook(service);

    // The entry insert fails after the transaction row has been written.
    prisma.faults.entryInsert = true;

    await expect(
      service.post({
        idempotencyKey: "commission:seller-order-1",
        kind: "COMMISSION_EARNED",
        currency: "PKR",
        occurredAt: new Date(),
        description: "Commission on delivered seller order",
        lines: [
          {
            accountId: receivable.id,
            direction: LedgerDirection.DEBIT,
            amountMinor: 100n,
          },
          {
            accountId: commission.id,
            direction: LedgerDirection.CREDIT,
            amountMinor: 100n,
          },
        ],
      }),
    ).rejects.toThrow("connection lost");

    // No orphan transaction with no entries under it.
    expect(prisma.rows.transactions).toHaveLength(0);
    expect(prisma.rows.entries).toHaveLength(0);
  });
});

describe("LedgerService.reverse", () => {
  async function postedCommission(service: LedgerService) {
    const { receivable, commission } = await sellerBook(service);
    const posted = await service.post({
      idempotencyKey: "commission:seller-order-1",
      kind: "COMMISSION_EARNED",
      currency: "PKR",
      occurredAt: new Date("2026-12-24T00:00:00.000Z"),
      description: "Commission on delivered seller order",
      lines: [
        {
          accountId: receivable.id,
          direction: LedgerDirection.DEBIT,
          amountMinor: 100n,
        },
        {
          accountId: commission.id,
          direction: LedgerDirection.CREDIT,
          amountMinor: 100n,
        },
      ],
    });
    return { posted, receivable, commission };
  }

  it("posts a new transaction rather than editing the original", async () => {
    const prisma = fakePrisma();
    const service = makeService(prisma);
    const { posted } = await postedCommission(service);

    const reversal = await service.reverse({
      transactionId: posted.id,
      idempotencyKey: "reversal:seller-order-1",
      reason: "Delivery was disputed and the order returned",
    });

    expect(reversal.id).not.toBe(posted.id);
    expect(reversal.reversesId).toBe(posted.id);
    expect(prisma.rows.transactions).toHaveLength(2);
    // The original is untouched and still in the book.
    expect(prisma.rows.transactions[0]).toMatchObject({ id: posted.id });
  });

  it("flips every side, so the two transactions net to nothing", async () => {
    const service = makeService(fakePrisma());
    const { posted, receivable } = await postedCommission(service);

    const reversal = await service.reverse({
      transactionId: posted.id,
      idempotencyKey: "reversal:seller-order-1",
      reason: "Order returned",
    });

    const reversed = reversal.entries.find(
      (e) => e.accountId === receivable.id,
    );
    expect(reversed?.direction).toBe(LedgerDirection.CREDIT);
    expect(minor(reversed?.amountMinor)).toBe("100");

    const balance = await service.balance(receivable.id);
    expect(minor(balance.balanceMinor)).toBe("0");
  });

  it("returns the existing reversal instead of reversing twice", async () => {
    const prisma = fakePrisma();
    const service = makeService(prisma);
    const { posted } = await postedCommission(service);

    const first = await service.reverse({
      transactionId: posted.id,
      idempotencyKey: "reversal:seller-order-1",
      reason: "Order returned",
    });
    const second = await service.reverse({
      transactionId: posted.id,
      idempotencyKey: "reversal:seller-order-1-again",
      reason: "Order returned, retried",
    });

    expect(second.id).toBe(first.id);
    expect(prisma.rows.transactions).toHaveLength(2);
  });
});

describe("LedgerService.balance", () => {
  it("reads a debit-normal account as positive when it is debited", async () => {
    const service = makeService(fakePrisma());
    const { receivable, commission } = await sellerBook(service);

    await service.post({
      idempotencyKey: "commission:1",
      kind: "COMMISSION_EARNED",
      currency: "PKR",
      occurredAt: new Date(),
      description: "Commission",
      lines: [
        {
          accountId: receivable.id,
          direction: LedgerDirection.DEBIT,
          amountMinor: 250n,
        },
        {
          accountId: commission.id,
          direction: LedgerDirection.CREDIT,
          amountMinor: 250n,
        },
      ],
    });

    const owed = await service.balance(receivable.id);
    expect(minor(owed.balanceMinor)).toBe("250");
    expect(minor(owed.debitsMinor)).toBe("250");
    expect(minor(owed.creditsMinor)).toBe("0");
  });

  it("reads a credit-normal account as positive when it is credited", async () => {
    const service = makeService(fakePrisma());
    const { receivable, commission } = await sellerBook(service);

    await service.post({
      idempotencyKey: "commission:1",
      kind: "COMMISSION_EARNED",
      currency: "PKR",
      occurredAt: new Date(),
      description: "Commission",
      lines: [
        {
          accountId: receivable.id,
          direction: LedgerDirection.DEBIT,
          amountMinor: 250n,
        },
        {
          accountId: commission.id,
          direction: LedgerDirection.CREDIT,
          amountMinor: 250n,
        },
      ],
    });

    const earned = await service.balance(commission.id);
    expect(minor(earned.balanceMinor)).toBe("250");
  });

  it("is derived from the entries, so there is no balance to fall out of step", async () => {
    const prisma = fakePrisma();
    const service = makeService(prisma);
    await sellerBook(service);
    // Nothing that looks like a stored balance exists on the account row.
    expect(Object.keys(prisma.rows.accounts[0])).not.toContain("balance");
    expect(Object.keys(prisma.rows.accounts[0])).not.toContain("balanceMinor");
  });
});
