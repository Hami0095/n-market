import { LedgerDirection } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import type { LedgerService } from "../ledger/ledger.service";
import type { PostingRequest } from "../ledger/posting";
import {
  CommissionSnapshotError,
  CommissionsService,
} from "./commissions.service";

/**
 * Jest serialises a failed assertion with JSON.stringify, which throws on a
 * bigint, so amounts are compared as strings. The values under test are still
 * bigints.
 */
const minor = (value: bigint | undefined): string => String(value);

type AccountLookup = { code: string; joinedTransaction: boolean };

const STORE = "11111111-1111-1111-1111-111111111111";
const SELLER_ORDER = "22222222-2222-2222-2222-222222222222";

const decimal = (value: number) => ({
  toFixed: (digits: number) => value.toFixed(digits),
});

type SellerOrderDouble = {
  id?: string;
  storeId?: string;
  items?: Array<{ quantity: number; commissionPerUnitMinor: bigint }>;
  platformFee?: number | null;
  currency?: string;
};

function fakes(sellerOrder: SellerOrderDouble = {}) {
  const posted: PostingRequest[] = [];
  const reversed: Array<{
    transactionId: string;
    reason: string;
    idempotencyKey: string;
  }> = [];
  let existingEarned: { id: string } | null = null;

  const prisma = {
    sellerOrder: {
      findUniqueOrThrow: async () => ({
        id: sellerOrder.id ?? SELLER_ORDER,
        storeId: sellerOrder.storeId ?? STORE,
        items: sellerOrder.items ?? [
          { quantity: 3, commissionPerUnitMinor: 100n },
        ],
        payment:
          sellerOrder.platformFee === null
            ? null
            : { platformFee: decimal(sellerOrder.platformFee ?? 23) },
        order: { currency: sellerOrder.currency ?? "PKR" },
      }),
    },
    ledgerTransaction: {
      findUnique: async () => existingEarned,
    },
  };

  const accountLookups: AccountLookup[] = [];

  const ledger = {
    ensureAccount: async (
      input: { code: string; storeId?: string | null },
      client?: unknown,
    ) => {
      accountLookups.push({
        code: input.code,
        joinedTransaction: client !== undefined,
      });
      return { id: `account:${input.code}:${input.storeId ?? "platform"}` };
    },
    post: async (request: PostingRequest) => {
      posted.push(request);
      return { id: "posted-1", entries: [] };
    },
    reverse: async (input: {
      transactionId: string;
      reason: string;
      idempotencyKey: string;
    }) => {
      reversed.push(input);
      return { id: "reversal-1", entries: [] };
    },
  };

  const service = new CommissionsService(
    prisma as unknown as PrismaService,
    ledger as unknown as LedgerService,
  );

  return {
    service,
    posted,
    reversed,
    accountLookups,
    /** Stands in for a caller's open transaction. */
    tx: prisma as unknown as never,
    setEarned: (id: string | null) =>
      (existingEarned = id === null ? null : { id }),
  };
}

describe("CommissionsService.commissionFor", () => {
  it("sums the per-item rate snapshotted onto each item", async () => {
    const { service } = fakes({
      items: [
        { quantity: 3, commissionPerUnitMinor: 100n },
        { quantity: 2, commissionPerUnitMinor: 100n },
      ],
      platformFee: 25,
    });

    const owed = await service.commissionFor(SELLER_ORDER);
    expect(owed.commissionMinor).toBe(500);
  });

  it("bills each item at the rate it was sold under, not the rate today", async () => {
    process.env.PLATFORM_COMMISSION_PER_ITEM_MINOR = "9999";
    try {
      const { service } = fakes({
        items: [{ quantity: 1, commissionPerUnitMinor: 100n }],
        platformFee: 1,
      });
      const owed = await service.commissionFor(SELLER_ORDER);
      expect(owed.commissionMinor).toBe(100);
    } finally {
      delete process.env.PLATFORM_COMMISSION_PER_ITEM_MINOR;
    }
  });

  it("takes the delivery share as whatever the charge kept beyond commission", async () => {
    const { service } = fakes({
      items: [{ quantity: 1, commissionPerUnitMinor: 100n }],
      platformFee: 51, // PKR 51: PKR 1 of commission, PKR 50 of delivery
    });

    const owed = await service.commissionFor(SELLER_ORDER);
    expect(owed.commissionMinor).toBe(100);
    expect(owed.deliveryMinor).toBe(5_000);
    expect(owed.platformFeeMinor).toBe(5_100);
  });

  it("refuses to bill a seller order with no payment behind it", async () => {
    const { service } = fakes({ platformFee: null });
    await expect(service.commissionFor(SELLER_ORDER)).rejects.toThrow(
      CommissionSnapshotError,
    );
  });

  it("refuses when the snapshots disagree with what the buyer was charged", async () => {
    // More commission snapshotted than the charge ever kept: one of the two is
    // wrong, and guessing which would bill a seller for money that was never
    // collected.
    const { service } = fakes({
      items: [{ quantity: 100, commissionPerUnitMinor: 100n }],
      platformFee: 1,
    });

    await expect(service.commissionFor(SELLER_ORDER)).rejects.toThrow(
      /snapshots 10000 of commission but only 100 was kept/,
    );
  });
});

describe("CommissionsService.recordEarnedOnDelivery", () => {
  it("debits the seller and credits both revenue accounts", async () => {
    const { service, posted } = fakes({
      items: [{ quantity: 1, commissionPerUnitMinor: 100n }],
      platformFee: 51,
    });

    await service.recordEarnedOnDelivery(
      SELLER_ORDER,
      new Date("2026-12-24T00:00:00.000Z"),
    );

    expect(posted).toHaveLength(1);
    const [request] = posted;
    expect(request.kind).toBe("COMMISSION_EARNED");

    const debit = request.lines.find(
      (line) => line.direction === LedgerDirection.DEBIT,
    );
    expect(debit?.accountId).toBe(`account:SELLER_RECEIVABLE:${STORE}`);
    expect(minor(debit?.amountMinor)).toBe("5100");

    const credits = request.lines.filter(
      (line) => line.direction === LedgerDirection.CREDIT,
    );
    expect(
      credits.map((line) => [line.accountId, String(line.amountMinor)]),
    ).toEqual([
      ["account:COMMISSION_REVENUE:platform", "100"],
      ["account:DELIVERY_REVENUE:platform", "5000"],
    ]);
  });

  it("never credits platform cash, because the seller holds the buyer's money", async () => {
    const { service, posted } = fakes({ platformFee: 51 });
    await service.recordEarnedOnDelivery(SELLER_ORDER, new Date());
    expect(
      posted[0].lines.some((line) => line.accountId.includes("PLATFORM_CASH")),
    ).toBe(false);
  });

  it("keys the posting on the seller order, so a repeat delivery bills once", async () => {
    const { service, posted } = fakes({ platformFee: 51 });
    await service.recordEarnedOnDelivery(SELLER_ORDER, new Date());
    expect(posted[0].idempotencyKey).toBe(`commission:earned:${SELLER_ORDER}`);
  });

  it("records when the delivery happened, not when it was posted", async () => {
    const delivered = new Date("2026-12-21T18:30:00.000Z");
    const { service, posted } = fakes({ platformFee: 51 });
    await service.recordEarnedOnDelivery(SELLER_ORDER, delivered);
    expect(posted[0].occurredAt).toBe(delivered);
  });

  it("omits the delivery line when the platform allocated no delivery", async () => {
    const { service, posted } = fakes({
      items: [{ quantity: 1, commissionPerUnitMinor: 100n }],
      platformFee: 1,
    });

    await service.recordEarnedOnDelivery(SELLER_ORDER, new Date());
    expect(posted[0].lines).toHaveLength(2);
  });

  it("omits the commission line when the rate was zero", async () => {
    const { service, posted } = fakes({
      items: [{ quantity: 1, commissionPerUnitMinor: 0n }],
      platformFee: 50,
    });

    await service.recordEarnedOnDelivery(SELLER_ORDER, new Date());
    const credits = posted[0].lines.filter(
      (line) => line.direction === LedgerDirection.CREDIT,
    );
    expect(credits).toHaveLength(1);
    expect(credits[0].accountId).toBe("account:DELIVERY_REVENUE:platform");
  });

  it("resolves its accounts outside the caller's transaction", async () => {
    // An account is reference data: one created for a posting that then rolls
    // back is an empty row stating nothing. Creating them inside the caller's
    // transaction instead adds round trips to a path holding a row lock, and
    // against a remote database that exceeded the transaction timeout.
    const { service, accountLookups, tx } = fakes({ platformFee: 51 });

    await service.recordEarnedOnDelivery(SELLER_ORDER, new Date(), tx);

    expect(accountLookups).not.toHaveLength(0);
    expect(
      accountLookups.every((lookup) => lookup.joinedTransaction === false),
    ).toBe(true);
  });

  it("posts nothing at all when the seller owes nothing", async () => {
    const { service, posted } = fakes({
      items: [{ quantity: 1, commissionPerUnitMinor: 0n }],
      platformFee: 0,
    });

    const result = await service.recordEarnedOnDelivery(
      SELLER_ORDER,
      new Date(),
    );
    expect(result).toBeNull();
    expect(posted).toHaveLength(0);
  });
});

describe("CommissionsService.reverseOnReturn", () => {
  it("reverses the transaction the delivery posted", async () => {
    const { service, reversed, setEarned } = fakes({ platformFee: 51 });
    setEarned("posted-1");

    await service.reverseOnReturn(SELLER_ORDER, "Buyer returned the goods");

    expect(reversed).toEqual([
      {
        transactionId: "posted-1",
        reason: "Buyer returned the goods",
        idempotencyKey: `commission:returned:${SELLER_ORDER}`,
      },
    ]);
  });

  it("does nothing when nothing was ever billed", async () => {
    const { service, reversed, setEarned } = fakes({ platformFee: 51 });
    setEarned(null);

    const result = await service.reverseOnReturn(SELLER_ORDER, "Returned");
    expect(result).toBeNull();
    expect(reversed).toHaveLength(0);
  });
});
