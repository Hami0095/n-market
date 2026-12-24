import {
  BadRequestException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { LedgerDirection, SellerPayoutStatus } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import type {
  PayoutProvider,
  PayoutResult,
} from "../../infrastructure/providers/payout-provider.interface";
import {
  MarketNotServedError,
  ProviderMarketRouter,
} from "../../infrastructure/providers/provider-market-router";
import type { LedgerService } from "../ledger/ledger.service";
import type { BillingEventsService } from "./billing-events.service";
import type { SellerBillingService } from "./seller-billing.service";
import { SellerPayoutsService } from "./seller-payouts.service";

const minor = (value: bigint | number | null | undefined): string =>
  String(value);

const STORE = "11111111-1111-1111-1111-111111111111";

type Options = {
  payout?: Record<string, unknown>;
  /** What the provider says when asked to send. */
  sendStatus?: PayoutResult["status"];
  /** What the provider says when asked what happened. */
  verifyStatus?: PayoutResult["status"];
  /** No provider reaches the destination. */
  unserved?: boolean;
};

function fakes(options: Options = {}) {
  const payouts: Array<Record<string, unknown>> = options.payout
    ? [options.payout]
    : [];
  const posted: Array<Record<string, unknown>> = [];
  const recorded: Array<Record<string, unknown>> = [];
  const sent: Array<Record<string, unknown>> = [];
  let nextId = 0;

  const client = {
    sellerPayout: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = {
          id: `payout-${++nextId}`,
          status: SellerPayoutStatus.PENDING,
          ...data,
        };
        payouts.push(row);
        return row;
      },
      findUniqueOrThrow: async () => {
        const found = payouts[0];
        if (!found) throw new Error("no such payout");
        return found;
      },
      findMany: async () => payouts,
      update: async ({ data }: { data: Record<string, unknown> }) => {
        Object.assign(payouts[0], data);
        return payouts[0];
      },
    },
  };

  const prisma = {
    ...client,
    $transaction: async <T>(work: (tx: unknown) => Promise<T>) => work(client),
  };

  const ledger = {
    ensureAccount: async ({ code }: { code: string }) => ({
      id: `account-${code}`,
    }),
    post: async (request: Record<string, unknown>) => {
      const row = { id: `posting-${posted.length + 1}`, ...request };
      posted.push(row);
      return row;
    },
    reverse: async (request: Record<string, unknown>) => {
      posted.push({ id: "reversal", ...request });
      return { id: "reversal" };
    },
  };

  const provider = {
    name: "test-provider",
    configured: true,
    capabilities: {
      platformCountry: "PK",
      destinations: [
        {
          country: "PK",
          currency: "PKR",
          rail: "WIRE",
          requiredRecipientFields: [],
          requiresAccessRequest: false,
        },
      ],
    },
    sendPayout: async (request: Record<string, unknown>) => {
      sent.push(request);
      return {
        providerReference: "provider-ref-1",
        status: options.sendStatus ?? "PENDING",
      };
    },
    verifyPayoutStatus: async () => ({
      providerReference: "provider-ref-1",
      status: options.verifyStatus ?? "PENDING",
    }),
  } as unknown as PayoutProvider;

  const router = {
    payoutRouteFor: () => {
      if (options.unserved)
        throw new MarketNotServedError("PAYOUT", "PK", "PKR");
      return { provider, destination: provider.capabilities.destinations[0] };
    },
  } as unknown as ProviderMarketRouter;

  const billing = {
    ensureProfile: async () => ({
      id: "profile-1",
      storeId: STORE,
      currency: "PKR",
    }),
  };

  return {
    service: new SellerPayoutsService(
      prisma as unknown as PrismaService,
      ledger as unknown as LedgerService,
      billing as unknown as SellerBillingService,
      {
        record: async (input: Record<string, unknown>) => {
          recorded.push(input);
          return null;
        },
      } as unknown as BillingEventsService,
      router,
    ),
    payouts,
    posted,
    recorded,
    sent,
  };
}

const pending = (over: Record<string, unknown> = {}) => ({
  id: "payout-1",
  storeId: STORE,
  reference: "PO-1",
  status: SellerPayoutStatus.PENDING,
  currency: "PKR",
  amountMinor: 50_000n,
  providerReference: null,
  clearingTransactionId: null,
  ...over,
});

const instructed = (over: Record<string, unknown> = {}) =>
  pending({
    status: SellerPayoutStatus.INSTRUCTED,
    instructedAt: new Date(),
    providerReference: "provider-ref-1",
    clearingTransactionId: "posting-1",
    ...over,
  });

describe("SellerPayoutsService.create", () => {
  it("refuses a destination no approved provider reaches", async () => {
    // Pakistan, in practice. Refused here rather than discovered when the
    // payout fails, so no row exists that nobody can ever pay.
    const { service, payouts } = fakes({ unserved: true });

    await expect(
      service.create({
        storeId: STORE,
        reference: "PO-1",
        amountMinor: 50_000n,
        country: "PK",
      }),
    ).rejects.toThrow(ServiceUnavailableException);

    expect(payouts).toHaveLength(0);
  });

  it.each([0n, -1n])("refuses an amount of %s", async (amountMinor) => {
    const { service } = fakes();
    await expect(
      service.create({
        storeId: STORE,
        reference: "PO-1",
        amountMinor,
        country: "PK",
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it("creates a payout pending, posting nothing", async () => {
    const { service, posted } = fakes();

    const payout = await service.create({
      storeId: STORE,
      reference: "PO-1",
      amountMinor: 50_000n,
      country: "PK",
    });

    expect(payout.status).toBe(SellerPayoutStatus.PENDING);
    expect(posted).toHaveLength(0);
  });

  it("records the rail the provider declared", async () => {
    const { service } = fakes();
    const payout = await service.create({
      storeId: STORE,
      reference: "PO-1",
      amountMinor: 50_000n,
      country: "PK",
    });
    expect(payout.rail).toBe("WIRE");
  });
});

describe("SellerPayoutsService.instruct", () => {
  const input = {
    payoutId: "payout-1",
    providerRecipientId: "recipient-1",
    country: "PK",
  };

  it("moves the amount into clearing, not out of the books", async () => {
    // The seller is not paid. The money is still owed, it is just in flight.
    const { service, posted } = fakes({ payout: pending() });

    await service.instruct(input);

    expect(posted).toHaveLength(1);
    expect(posted[0]).toMatchObject({ kind: "PAYOUT_INSTRUCTED" });
    expect(posted[0].lines).toEqual([
      {
        accountId: "account-SELLER_PAYABLE",
        direction: LedgerDirection.DEBIT,
        amountMinor: 50_000n,
      },
      {
        accountId: "account-SELLER_SETTLEMENT_CLEARING",
        direction: LedgerDirection.CREDIT,
        amountMinor: 50_000n,
      },
    ]);
  });

  it("does not mark the payout paid", async () => {
    // The rule the whole service exists for: accepting an instruction is not
    // being paid.
    const { service } = fakes({ payout: pending() });

    const payout = await service.instruct(input);

    expect(payout.status).toBe(SellerPayoutStatus.INSTRUCTED);
    expect(payout.confirmedAt).toBeUndefined();
  });

  it("sends the amount as a decimal string, not a float", async () => {
    const { service, sent } = fakes({ payout: pending() });

    await service.instruct(input);

    expect(sent[0].money).toEqual({ amount: "500.00", currency: "PKR" });
  });

  it("posts nothing when the provider refuses the instruction outright", async () => {
    // Nothing moved, so nothing is recorded as having moved.
    const { service, posted } = fakes({
      payout: pending(),
      sendStatus: "FAILED",
    });

    const payout = await service.instruct(input);

    expect(payout.status).toBe(SellerPayoutStatus.FAILED);
    expect(posted).toHaveLength(0);
  });

  it("returns an already-instructed payout rather than sending twice", async () => {
    const { service, sent } = fakes({ payout: instructed() });

    await service.instruct(input);

    expect(sent).toHaveLength(0);
  });

  it("keys the posting to the payout", async () => {
    const { service, posted } = fakes({ payout: pending() });
    await service.instruct(input);
    expect(posted[0].idempotencyKey).toBe("payout:instructed:payout-1");
  });
});

describe("SellerPayoutsService.reconcile", () => {
  it("leaves a payout alone while the provider still says pending", async () => {
    const { service, posted } = fakes({
      payout: instructed(),
      verifyStatus: "PENDING",
    });

    const payout = await service.reconcile("payout-1", "PK");

    expect(payout.status).toBe(SellerPayoutStatus.INSTRUCTED);
    expect(posted).toHaveLength(0);
  });

  it("marks it paid only when the provider says it was paid", async () => {
    const { service, posted, payouts } = fakes({
      payout: instructed(),
      verifyStatus: "PAID",
    });

    const payout = await service.reconcile("payout-1", "PK");

    expect(payout.status).toBe(SellerPayoutStatus.PAID);
    expect(payouts[0].paidTransactionId).toBe("posting-1");
    expect(posted[0]).toMatchObject({ kind: "PAYOUT_PAID" });
  });

  it("clears the amount out of clearing and into cash when paid", async () => {
    const { service, posted } = fakes({
      payout: instructed(),
      verifyStatus: "PAID",
    });

    await service.reconcile("payout-1", "PK");

    expect(posted[0].lines).toEqual([
      {
        accountId: "account-SELLER_SETTLEMENT_CLEARING",
        direction: LedgerDirection.DEBIT,
        amountMinor: 50_000n,
      },
      {
        accountId: "account-PLATFORM_CASH",
        direction: LedgerDirection.CREDIT,
        amountMinor: 50_000n,
      },
    ]);
  });

  it("reverses the clearing posting when the provider says it failed", async () => {
    // The amount goes back to being owed. The instruction posting stays: the
    // platform did instruct it, and the books should say so.
    const { service, posted } = fakes({
      payout: instructed(),
      verifyStatus: "FAILED",
    });

    const payout = await service.reconcile("payout-1", "PK");

    expect(payout.status).toBe(SellerPayoutStatus.FAILED);
    expect(posted[0]).toMatchObject({ transactionId: "posting-1" });
  });

  it("refuses to reconcile a payout that was never instructed", async () => {
    const { service } = fakes({ payout: pending() });
    await expect(service.reconcile("payout-1", "PK")).rejects.toThrow(
      /never instructed/,
    );
  });

  it("returns an already-paid payout without asking again", async () => {
    const { service, posted } = fakes({
      payout: instructed({
        status: SellerPayoutStatus.PAID,
        confirmedAt: new Date(),
        paidTransactionId: "posting-9",
      }),
    });

    await service.reconcile("payout-1", "PK");
    expect(posted).toHaveLength(0);
  });

  it("tells the seller when a payout is confirmed", async () => {
    const { service, recorded } = fakes({
      payout: instructed(),
      verifyStatus: "PAID",
    });

    await service.reconcile("payout-1", "PK");

    expect(recorded.map((event) => event.kind)).toContain("PAYOUT_PAID");
  });
});

describe("SellerPayoutsService.fail", () => {
  it("refuses to mark a paid payout failed", async () => {
    const { service } = fakes({
      payout: instructed({
        status: SellerPayoutStatus.PAID,
        confirmedAt: new Date(),
      }),
    });

    await expect(
      service.fail({ payoutId: "payout-1", reason: "changed my mind" }),
    ).rejects.toThrow(/Reverse it/);
  });

  it("refuses to fail a payout without a reason", async () => {
    const { service } = fakes({ payout: instructed() });
    await expect(
      service.fail({ payoutId: "payout-1", reason: " " }),
    ).rejects.toThrow(BadRequestException);
  });

  it("records the amount so the seller can see what did not arrive", async () => {
    const { service, recorded } = fakes({ payout: instructed() });

    await service.fail({ payoutId: "payout-1", reason: "Bank rejected it" });

    const event = recorded.find((row) => row.kind === "PAYOUT_FAILED");
    expect(minor((event?.payload as Record<string, bigint>).amountMinor)).toBe(
      "50000",
    );
  });
});
