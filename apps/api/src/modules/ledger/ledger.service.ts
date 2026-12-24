import { Injectable } from "@nestjs/common";
import {
  LedgerDirection,
  Prisma,
  type LedgerAccount,
  type LedgerEntry,
  type LedgerTransaction,
} from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import {
  LEDGER_ACCOUNTS,
  LEDGER_ACCOUNT_SCOPE,
  type LedgerAccountCode,
} from "./chart-of-accounts";
import {
  assertBalanced,
  reverseLines,
  type PostingLine,
  type PostingRequest,
} from "./posting";

export type PostedTransaction = LedgerTransaction & { entries: LedgerEntry[] };

/**
 * A caller's open transaction, when a posting has to be atomic with whatever
 * else that caller is doing — a delivery confirmation and the commission it
 * earns are one event, and must not be able to half-happen.
 */
export type LedgerClient = Prisma.TransactionClient;

/** A balance, read out of the entries rather than out of a stored column. */
export type AccountBalance = {
  accountId: string;
  code: string;
  currency: string;
  storeId: string | null;
  /** Signed in the account's own normal direction: positive means "as expected". */
  balanceMinor: bigint;
  debitsMinor: bigint;
  creditsMinor: bigint;
};

export class LedgerAccountScopeError extends Error {}

/**
 * The only way anything is written to the ledger.
 *
 * Nothing else in the codebase may insert a `ledger_entry`. Every balance is
 * computed from entries on read; there is no balance column to update, so
 * there is no state that can disagree with the entries behind it.
 */
@Injectable()
export class LedgerService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Finds or creates an account, and returns it.
   *
   * Creation is idempotent against a concurrent caller: the unique index on
   * (code, currency, scope) is the arbiter, and a lost race re-reads the row
   * the winner wrote rather than failing the posting that needed it.
   */
  async ensureAccount(
    input: {
      code: LedgerAccountCode;
      currency: string;
      storeId?: string | null;
    },
    client?: LedgerClient,
  ): Promise<LedgerAccount> {
    const definition = LEDGER_ACCOUNTS[input.code];
    const storeId = input.storeId ?? null;

    if (definition.scope === LEDGER_ACCOUNT_SCOPE.SELLER && storeId === null)
      throw new LedgerAccountScopeError(
        `${input.code} is a per-seller account and needs a storeId`,
      );

    if (definition.scope === LEDGER_ACCOUNT_SCOPE.PLATFORM && storeId !== null)
      throw new LedgerAccountScopeError(
        `${input.code} is a platform-wide account and must not be scoped to a store`,
      );

    const currency = input.currency.toUpperCase();
    const db = client ?? this.prisma;
    const existing = await this.findAccount(
      definition.code,
      currency,
      storeId,
      client,
    );
    if (existing) return existing;

    try {
      return await db.ledgerAccount.create({
        data: {
          code: definition.code,
          kind: definition.kind,
          normal: definition.normal,
          name: definition.name,
          currency,
          storeId,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const raced = await this.findAccount(
          definition.code,
          currency,
          storeId,
        );
        if (raced) return raced;
      }
      throw error;
    }
  }

  /**
   * Posts one balanced transaction.
   *
   * Everything happens in one database transaction, so a posting is either
   * wholly in the book or wholly absent. There is no state in which some of a
   * transaction's entries exist: the balance trigger is deferred to commit, so
   * even a half-written transaction cannot be committed.
   *
   * Replaying the same `idempotencyKey` returns the transaction already
   * written. It does not post again and it does not raise: a retried webhook,
   * a retried job and a double-clicked button are all the same event, and the
   * caller should be able to treat them that way.
   */
  async post(
    request: PostingRequest,
    client?: LedgerClient,
  ): Promise<PostedTransaction> {
    assertBalanced(request.lines);

    const already = await this.findByIdempotencyKey(
      request.idempotencyKey,
      client,
    );
    if (already) return already;

    // Given a caller's transaction, join it rather than opening another:
    // Prisma has no nested transaction, and a separate one would be able to
    // commit a posting for an event that then rolled back.
    const run = client
      ? (work: (tx: LedgerClient) => Promise<PostedTransaction>) => work(client)
      : (work: (tx: LedgerClient) => Promise<PostedTransaction>) =>
          this.prisma.$transaction(work);

    try {
      return await run(async (tx) => {
        const transaction = await tx.ledgerTransaction.create({
          data: {
            idempotencyKey: request.idempotencyKey,
            kind: request.kind,
            currency: request.currency.toUpperCase(),
            occurredAt: request.occurredAt,
            description: request.description,
            metadata: (request.metadata ??
              Prisma.DbNull) as Prisma.InputJsonValue,
            reversesId: request.reversesId ?? null,
          },
        });

        await tx.ledgerEntry.createMany({
          data: request.lines.map((line) => ({
            transactionId: transaction.id,
            accountId: line.accountId,
            direction: line.direction,
            amountMinor: line.amountMinor,
          })),
        });

        const entries = await tx.ledgerEntry.findMany({
          where: { transactionId: transaction.id },
          orderBy: { createdAt: "asc" },
        });

        return { ...transaction, entries };
      });
    } catch (error) {
      // A concurrent caller won the idempotency key. Its transaction is the
      // one that happened; return that rather than reporting a conflict the
      // caller cannot act on.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        // Re-read outside the caller's transaction: if they gave us one it is
        // now aborted, and reading through it would fail again.
        const raced = await this.findByIdempotencyKey(request.idempotencyKey);
        if (raced) return raced;
      }
      throw error;
    }
  }

  /**
   * Posts the transaction that undoes `transactionId`.
   *
   * The original is left exactly as it was. Correcting a ledger by editing it
   * destroys the record of the mistake, which is the part an auditor most
   * needs to see.
   *
   * A transaction can be reversed once; the unique index on `reversesId`
   * enforces that, so a retried reversal returns the existing one.
   */
  async reverse(
    input: {
      transactionId: string;
      idempotencyKey: string;
      reason: string;
      occurredAt?: Date;
    },
    client?: LedgerClient,
  ): Promise<PostedTransaction> {
    const original = await (
      client ?? this.prisma
    ).ledgerTransaction.findUniqueOrThrow({
      where: { id: input.transactionId },
      include: { entries: true, reversedBy: { include: { entries: true } } },
    });

    if (original.reversedBy) return original.reversedBy;

    return this.post(
      {
        idempotencyKey: input.idempotencyKey,
        kind: `REVERSAL_${original.kind}`,
        currency: original.currency,
        occurredAt: input.occurredAt ?? new Date(),
        description: input.reason,
        reversesId: original.id,
        lines: reverseLines(
          original.entries.map((entry) => ({
            accountId: entry.accountId,
            direction: entry.direction,
            amountMinor: entry.amountMinor,
          })),
        ),
      },
      client,
    );
  }

  /**
   * The balance of one account, as of `asOf` if given.
   *
   * Summed from the entries every time. Caching this would reintroduce exactly
   * the mutable balance the ledger exists to avoid; if the aggregate ever
   * becomes slow the answer is a periodic closing balance posted *into* the
   * ledger, not a column alongside it.
   */
  async balance(accountId: string, asOf?: Date): Promise<AccountBalance> {
    const account = await this.prisma.ledgerAccount.findUniqueOrThrow({
      where: { id: accountId },
    });

    const grouped = await this.prisma.ledgerEntry.groupBy({
      by: ["direction"],
      where: {
        accountId,
        ...(asOf ? { transaction: { occurredAt: { lte: asOf } } } : {}),
      },
      _sum: { amountMinor: true },
    });

    const side = (direction: LedgerDirection): bigint =>
      grouped.find((row) => row.direction === direction)?._sum.amountMinor ??
      0n;

    const debits = side(LedgerDirection.DEBIT);
    const credits = side(LedgerDirection.CREDIT);

    return {
      accountId: account.id,
      code: account.code,
      currency: account.currency,
      storeId: account.storeId,
      debitsMinor: debits,
      creditsMinor: credits,
      balanceMinor:
        account.normal === LedgerDirection.DEBIT
          ? debits - credits
          : credits - debits,
    };
  }

  /**
   * Proves the whole book balances: total debits must equal total credits.
   *
   * Cheap, and worth running as a scheduled check. If this ever fails, a
   * posting reached the database by a route that bypassed `post`.
   */
  async trialBalance(currency: string): Promise<{
    balanced: boolean;
    debitsMinor: bigint;
    creditsMinor: bigint;
  }> {
    const grouped = await this.prisma.ledgerEntry.groupBy({
      by: ["direction"],
      where: { account: { currency: currency.toUpperCase() } },
      _sum: { amountMinor: true },
    });

    const side = (direction: LedgerDirection): bigint =>
      grouped.find((row) => row.direction === direction)?._sum.amountMinor ??
      0n;

    const debitsMinor = side(LedgerDirection.DEBIT);
    const creditsMinor = side(LedgerDirection.CREDIT);

    return {
      balanced: debitsMinor === creditsMinor,
      debitsMinor,
      creditsMinor,
    };
  }

  private async findAccount(
    code: string,
    currency: string,
    storeId: string | null,
    client?: LedgerClient,
  ): Promise<LedgerAccount | null> {
    return (client ?? this.prisma).ledgerAccount.findFirst({
      where: { code, currency, storeId },
    });
  }

  private async findByIdempotencyKey(
    idempotencyKey: string,
    client?: LedgerClient,
  ): Promise<PostedTransaction | null> {
    return (client ?? this.prisma).ledgerTransaction.findUnique({
      where: { idempotencyKey },
      include: { entries: true },
    });
  }
}

export type { PostingLine, PostingRequest };
