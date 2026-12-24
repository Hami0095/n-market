import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { OrderStatus } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import type { CommissionsService } from "../commissions/commissions.service";
import { FulfilmentService } from "./fulfilment.service";

const STORE = "11111111-1111-1111-1111-111111111111";
const OTHER_STORE = "33333333-3333-3333-3333-333333333333";
const SELLER_ORDER = "22222222-2222-2222-2222-222222222222";

type Options = {
  status?: OrderStatus;
  storeId?: string;
  missing?: boolean;
  postingFails?: boolean;
};

function fakes(options: Options = {}) {
  const row = {
    id: SELLER_ORDER,
    storeId: options.storeId ?? STORE,
    status: options.status ?? OrderStatus.CONFIRMED,
  };

  const updates: Array<{ id: string; status: OrderStatus }> = [];
  const earned: Array<{ sellerOrderId: string; occurredAt: Date }> = [];
  const reversals: Array<{ sellerOrderId: string; reason: string }> = [];
  const locked: string[] = [];
  let committed = true;

  const tx = {
    $queryRaw: async (strings: TemplateStringsArray, id: string) => {
      // The lock is the point of this query, so the test checks it is asked
      // for rather than only that a row came back.
      if (strings.join("?").includes("FOR UPDATE")) locked.push(id);
      return options.missing ? [] : [row];
    },
    sellerOrder: {
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { status: OrderStatus };
      }) => {
        updates.push({ id: where.id, status: data.status });
        return { ...row, status: data.status };
      },
    },
  };

  const prisma = {
    $transaction: async <T>(work: (client: unknown) => Promise<T>) => {
      try {
        const result = await work(tx);
        committed = true;
        return result;
      } catch (error) {
        // Everything the callback did is discarded, the way a rolled back
        // transaction discards it.
        committed = false;
        updates.length = 0;
        throw error;
      }
    },
  };

  const commissions = {
    recordEarnedOnDelivery: async (sellerOrderId: string, occurredAt: Date) => {
      if (options.postingFails) throw new Error("ledger unavailable");
      earned.push({ sellerOrderId, occurredAt });
      return { id: "ledger-1" };
    },
    reverseOnReturn: async (sellerOrderId: string, reason: string) => {
      reversals.push({ sellerOrderId, reason });
      return { id: "reversal-1" };
    },
  };

  const service = new FulfilmentService(
    prisma as unknown as PrismaService,
    commissions as unknown as CommissionsService,
  );

  return {
    service,
    updates,
    earned,
    reversals,
    locked,
    didCommit: () => committed,
  };
}

describe("FulfilmentService.confirmDelivery", () => {
  it("marks the order delivered and bills the seller in one go", async () => {
    const { service, updates, earned } = fakes({
      status: OrderStatus.CONFIRMED,
    });

    const result = await service.confirmDelivery({
      sellerOrderId: SELLER_ORDER,
      storeId: STORE,
    });

    expect(updates).toEqual([
      { id: SELLER_ORDER, status: OrderStatus.FULFILLED },
    ]);
    expect(earned.map((call) => call.sellerOrderId)).toEqual([SELLER_ORDER]);
    expect(result.ledgerTransactionId).toBe("ledger-1");
  });

  it("locks the row, so two confirmations cannot both proceed", async () => {
    const { service, locked } = fakes();
    await service.confirmDelivery({
      sellerOrderId: SELLER_ORDER,
      storeId: STORE,
    });
    expect(locked).toEqual([SELLER_ORDER]);
  });

  it("refuses a store confirming someone else's delivery", async () => {
    // Otherwise a seller could bill a commission on an order that is not
    // theirs, and mark goods delivered that they never sent.
    const { service, earned, updates } = fakes({ storeId: OTHER_STORE });

    await expect(
      service.confirmDelivery({ sellerOrderId: SELLER_ORDER, storeId: STORE }),
    ).rejects.toThrow(ForbiddenException);

    expect(updates).toHaveLength(0);
    expect(earned).toHaveLength(0);
  });

  it("refuses an order that does not exist", async () => {
    const { service } = fakes({ missing: true });
    await expect(
      service.confirmDelivery({ sellerOrderId: SELLER_ORDER, storeId: STORE }),
    ).rejects.toThrow(NotFoundException);
  });

  it("refuses to deliver an order that is still pending", async () => {
    const { service } = fakes({ status: OrderStatus.PENDING });
    await expect(
      service.confirmDelivery({ sellerOrderId: SELLER_ORDER, storeId: STORE }),
    ).rejects.toThrow(BadRequestException);
  });

  it("refuses to deliver a cancelled order", async () => {
    const { service } = fakes({ status: OrderStatus.CANCELLED });
    await expect(
      service.confirmDelivery({ sellerOrderId: SELLER_ORDER, storeId: STORE }),
    ).rejects.toThrow(/cancelled cannot be marked fulfilled/);
  });

  it("refuses to deliver an order that is already delivered", async () => {
    // The business rule stops a second billing before idempotency has to.
    const { service, earned } = fakes({ status: OrderStatus.FULFILLED });
    await expect(
      service.confirmDelivery({ sellerOrderId: SELLER_ORDER, storeId: STORE }),
    ).rejects.toThrow(BadRequestException);
    expect(earned).toHaveLength(0);
  });

  it("does not mark the order delivered when the billing fails", async () => {
    // A seller marked delivered but never billed would be invisible: nothing
    // would ever look at that order again.
    const { service, updates, didCommit } = fakes({ postingFails: true });

    await expect(
      service.confirmDelivery({ sellerOrderId: SELLER_ORDER, storeId: STORE }),
    ).rejects.toThrow("ledger unavailable");

    expect(didCommit()).toBe(false);
    expect(updates).toHaveLength(0);
  });

  it("bills against when delivery happened, not when it was processed", async () => {
    // Settlement periods are cut on the business event. A delivery confirmed
    // on Sunday and processed on Monday belongs in Sunday's week.
    const delivered = new Date("2026-12-21T18:30:00.000Z");
    const { service, earned } = fakes();

    await service.confirmDelivery({
      sellerOrderId: SELLER_ORDER,
      storeId: STORE,
      deliveredAt: delivered,
    });

    expect(earned[0].occurredAt).toBe(delivered);
  });

  it("falls back to now when no delivery time is given", async () => {
    const before = Date.now();
    const { service, earned } = fakes();

    await service.confirmDelivery({
      sellerOrderId: SELLER_ORDER,
      storeId: STORE,
    });

    expect(earned[0].occurredAt.getTime()).toBeGreaterThanOrEqual(before);
  });
});

describe("FulfilmentService.recordReturn", () => {
  it("reverses the fee on a delivered order that came back", async () => {
    const { service, updates, reversals } = fakes({
      status: OrderStatus.FULFILLED,
    });

    await service.recordReturn({
      sellerOrderId: SELLER_ORDER,
      storeId: STORE,
      reason: "Buyer refused the goods",
    });

    expect(updates).toEqual([
      { id: SELLER_ORDER, status: OrderStatus.REFUNDED },
    ]);
    expect(reversals).toEqual([
      { sellerOrderId: SELLER_ORDER, reason: "Buyer refused the goods" },
    ]);
  });

  it("refuses to return an order that was never delivered", async () => {
    const { service, reversals } = fakes({ status: OrderStatus.CONFIRMED });
    await expect(
      service.recordReturn({
        sellerOrderId: SELLER_ORDER,
        storeId: STORE,
        reason: "Changed their mind",
      }),
    ).rejects.toThrow(BadRequestException);
    expect(reversals).toHaveLength(0);
  });

  it("refuses a store returning someone else's order", async () => {
    const { service } = fakes({
      status: OrderStatus.FULFILLED,
      storeId: OTHER_STORE,
    });
    await expect(
      service.recordReturn({
        sellerOrderId: SELLER_ORDER,
        storeId: STORE,
        reason: "Returned",
      }),
    ).rejects.toThrow(ForbiddenException);
  });
});
