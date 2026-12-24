import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { OrderStatus } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import type { CommissionsService } from "../commissions/commissions.service";
import { FulfilmentService } from "./fulfilment.service";
import { SHIPMENT_STAGE } from "./seller-order-stage";

const STORE = "11111111-1111-1111-1111-111111111111";
const OTHER_STORE = "33333333-3333-3333-3333-333333333333";
const SELLER_ORDER = "22222222-2222-2222-2222-222222222222";

type Options = {
  status?: OrderStatus;
  shipmentStatus?: string | null;
  completedAt?: Date | null;
  storeId?: string;
  missing?: boolean;
  postingFails?: boolean;
  items?: Array<{ variantId: string; quantity: number }>;
};

function fakes(options: Options = {}) {
  const row = {
    id: SELLER_ORDER,
    storeId: options.storeId ?? STORE,
    status: options.status ?? OrderStatus.PENDING,
  };

  const updates: Array<Record<string, unknown>> = [];
  const shipments: Array<Record<string, unknown>> = [];
  const events: Array<Record<string, unknown>> = [];
  const restocked: Array<{ variantId: string; by: number }> = [];
  const earned: Array<{ sellerOrderId: string; occurredAt: Date }> = [];
  const reversals: Array<{ sellerOrderId: string; reason: string }> = [];
  const locked: string[] = [];
  let committed = true;

  const shipment =
    options.shipmentStatus === undefined || options.shipmentStatus === null
      ? null
      : { id: "shipment-1", status: options.shipmentStatus };

  const tx = {
    $queryRaw: async (strings: TemplateStringsArray, id: string) => {
      // The lock is the point of this query, so the test checks it is asked
      // for rather than only that a row came back.
      if (strings.join("?").includes("FOR UPDATE")) locked.push(id);
      return options.missing ? [] : [row];
    },
    sellerOrder: {
      findUniqueOrThrow: async () => ({
        completedAt: options.completedAt ?? null,
        shipment,
        items: options.items ?? [{ variantId: "variant-1", quantity: 2 }],
      }),
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Record<string, unknown>;
      }) => {
        updates.push({ id: where.id, ...data });
        return row;
      },
    },
    shipment: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        shipments.push({ action: "create", ...data });
        return { id: "shipment-new" };
      },
      update: async ({ data }: { data: Record<string, unknown> }) => {
        shipments.push({ action: "update", ...data });
        return { id: "shipment-1" };
      },
    },
    shipmentEvent: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        events.push(data);
        return data;
      },
    },
    inventory: {
      updateMany: async ({
        where,
        data,
      }: {
        where: { variantId: string };
        data: { quantity: { increment: number } };
      }) => {
        restocked.push({
          variantId: where.variantId,
          by: data.quantity.increment,
        });
        return { count: 1 };
      },
    },
  };

  const limits: Array<Record<string, unknown> | undefined> = [];

  const prisma = {
    $transaction: async <T>(
      work: (client: unknown) => Promise<T>,
      options?: Record<string, unknown>,
    ) => {
      limits.push(options);
      try {
        const result = await work(tx);
        committed = true;
        return result;
      } catch (error) {
        // Everything the callback did is discarded, the way a rolled back
        // transaction discards it.
        committed = false;
        updates.length = 0;
        shipments.length = 0;
        events.length = 0;
        restocked.length = 0;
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
    shipments,
    events,
    restocked,
    earned,
    reversals,
    locked,
    limits,
    didCommit: () => committed,
  };
}

const atStage = {
  new: {},
  accepted: {
    status: OrderStatus.CONFIRMED,
    shipmentStatus: SHIPMENT_STAGE.PENDING,
  },
  processing: {
    status: OrderStatus.CONFIRMED,
    shipmentStatus: SHIPMENT_STAGE.PACKING,
  },
  dispatched: {
    status: OrderStatus.CONFIRMED,
    shipmentStatus: SHIPMENT_STAGE.DISPATCHED,
  },
  delivered: {
    status: OrderStatus.FULFILLED,
    shipmentStatus: SHIPMENT_STAGE.DELIVERED,
  },
} satisfies Record<string, Options>;

describe("FulfilmentService.changeStage", () => {
  it("accepts a new order and opens a consignment for it", async () => {
    const { service, updates, shipments, events } = fakes(atStage.new);

    const result = await service.changeStage({
      sellerOrderId: SELLER_ORDER,
      storeId: STORE,
      to: "ACCEPTED",
    });

    expect(result.stage).toBe("ACCEPTED");
    expect(updates[0]).toMatchObject({ status: OrderStatus.CONFIRMED });
    expect(shipments[0]).toMatchObject({
      action: "create",
      status: SHIPMENT_STAGE.PENDING,
    });
    expect(events[0]).toMatchObject({ status: "ACCEPTED" });
  });

  it("moves to packing without touching the order's status", async () => {
    // Packing is a fact about the consignment, not about the order.
    const { service, updates, shipments } = fakes(atStage.accepted);

    await service.changeStage({
      sellerOrderId: SELLER_ORDER,
      storeId: STORE,
      to: "PROCESSING",
    });

    expect(updates[0]).not.toHaveProperty("status");
    expect(shipments[0]).toMatchObject({
      action: "update",
      status: SHIPMENT_STAGE.PACKING,
    });
  });

  it("records the courier and tracking number on dispatch", async () => {
    const { service, shipments } = fakes(atStage.processing);

    await service.changeStage({
      sellerOrderId: SELLER_ORDER,
      storeId: STORE,
      to: "DISPATCHED",
      courier: "TCS",
      trackingNumber: "TCS-99",
    });

    expect(shipments[0]).toMatchObject({
      status: SHIPMENT_STAGE.DISPATCHED,
      carrier: "TCS",
      trackingNumber: "TCS-99",
    });
  });

  it("refuses to dispatch with no tracking number", async () => {
    // The buyer is told the order is on its way; without a number they have
    // nothing to follow it with.
    const { service, updates } = fakes(atStage.processing);

    await expect(
      service.changeStage({
        sellerOrderId: SELLER_ORDER,
        storeId: STORE,
        to: "DISPATCHED",
      }),
    ).rejects.toThrow(BadRequestException);

    expect(updates).toHaveLength(0);
  });

  it("refuses a tracking number that is only whitespace", async () => {
    const { service } = fakes(atStage.processing);
    await expect(
      service.changeStage({
        sellerOrderId: SELLER_ORDER,
        storeId: STORE,
        to: "DISPATCHED",
        trackingNumber: "   ",
      }),
    ).rejects.toThrow(/tracking number/);
  });

  it("marks the order delivered and bills the seller in one go", async () => {
    const { service, updates, earned } = fakes(atStage.dispatched);

    const result = await service.changeStage({
      sellerOrderId: SELLER_ORDER,
      storeId: STORE,
      to: "DELIVERED",
    });

    expect(updates[0]).toMatchObject({ status: OrderStatus.FULFILLED });
    expect(earned.map((call) => call.sellerOrderId)).toEqual([SELLER_ORDER]);
    expect(result.ledgerTransactionId).toBe("ledger-1");
  });

  it("closes a delivered order without billing it again", async () => {
    const { service, updates, earned } = fakes(atStage.delivered);

    await service.changeStage({
      sellerOrderId: SELLER_ORDER,
      storeId: STORE,
      to: "COMPLETED",
    });

    expect(updates[0]).toHaveProperty("completedAt");
    expect(earned).toHaveLength(0);
  });

  it("puts a cancelled order's stock back on the shelf", async () => {
    const { service, restocked } = fakes({
      ...atStage.accepted,
      items: [
        { variantId: "variant-1", quantity: 2 },
        { variantId: "variant-2", quantity: 1 },
      ],
    });

    await service.changeStage({
      sellerOrderId: SELLER_ORDER,
      storeId: STORE,
      to: "CANCELLED",
      reason: "Out of stock after all",
    });

    expect(restocked).toEqual([
      { variantId: "variant-1", by: 2 },
      { variantId: "variant-2", by: 1 },
    ]);
  });

  it("does not restock a return, whose goods may never come back", async () => {
    const { service, restocked, reversals } = fakes(atStage.delivered);

    await service.changeStage({
      sellerOrderId: SELLER_ORDER,
      storeId: STORE,
      to: "RETURNED",
      reason: "Buyer refused the goods",
    });

    expect(restocked).toHaveLength(0);
    expect(reversals).toEqual([
      { sellerOrderId: SELLER_ORDER, reason: "Buyer refused the goods" },
    ]);
  });

  it("gives the transaction longer than Prisma's five-second default", async () => {
    // A delivery confirmation does the lock, the stage change, the
    // consignment, its event and the ledger posting. Against a managed
    // database that is five network round trips too many, and the transaction
    // expires on the one action that bills the seller.
    const { service, limits } = fakes(atStage.dispatched);
    await service.changeStage({
      sellerOrderId: SELLER_ORDER,
      storeId: STORE,
      to: "DELIVERED",
    });
    expect(limits[0]?.timeout).toBeGreaterThan(5_000);
  });

  it("locks the row, so two confirmations cannot both proceed", async () => {
    const { service, locked } = fakes(atStage.dispatched);
    await service.changeStage({
      sellerOrderId: SELLER_ORDER,
      storeId: STORE,
      to: "DELIVERED",
    });
    expect(locked).toEqual([SELLER_ORDER]);
  });

  it("refuses a store acting on someone else's order", async () => {
    // Otherwise a seller could bill a commission on an order that is not
    // theirs, and mark goods delivered that they never sent.
    const { service, earned, updates } = fakes({
      ...atStage.dispatched,
      storeId: OTHER_STORE,
    });

    await expect(
      service.changeStage({
        sellerOrderId: SELLER_ORDER,
        storeId: STORE,
        to: "DELIVERED",
      }),
    ).rejects.toThrow(ForbiddenException);

    expect(updates).toHaveLength(0);
    expect(earned).toHaveLength(0);
  });

  it("refuses an order that does not exist", async () => {
    const { service } = fakes({ missing: true });
    await expect(
      service.changeStage({
        sellerOrderId: SELLER_ORDER,
        storeId: STORE,
        to: "ACCEPTED",
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it.each([
    ["new", "DELIVERED"],
    ["accepted", "DELIVERED"],
    ["processing", "DELIVERED"],
    ["delivered", "DISPATCHED"],
    ["new", "COMPLETED"],
  ] as const)("refuses %s → %s", async (from, to) => {
    const { service, earned } = fakes(atStage[from]);
    await expect(
      service.changeStage({
        sellerOrderId: SELLER_ORDER,
        storeId: STORE,
        to,
        trackingNumber: "TCS-99",
      }),
    ).rejects.toThrow(BadRequestException);
    expect(earned).toHaveLength(0);
  });

  it("refuses to deliver an order that is already delivered", async () => {
    // The stage machine stops a second billing before idempotency has to.
    const { service, earned } = fakes(atStage.delivered);
    await expect(
      service.changeStage({
        sellerOrderId: SELLER_ORDER,
        storeId: STORE,
        to: "DELIVERED",
      }),
    ).rejects.toThrow(/delivered cannot be marked delivered/);
    expect(earned).toHaveLength(0);
  });

  it("refuses every move out of a cancelled order", async () => {
    const { service } = fakes({ status: OrderStatus.CANCELLED });
    await expect(
      service.changeStage({
        sellerOrderId: SELLER_ORDER,
        storeId: STORE,
        to: "ACCEPTED",
      }),
    ).rejects.toThrow(/cancelled cannot be marked accepted/);
  });

  it("does not mark the order delivered when the billing fails", async () => {
    // A seller marked delivered but never billed would be invisible: nothing
    // would ever look at that order again.
    const { service, updates, events, didCommit } = fakes({
      ...atStage.dispatched,
      postingFails: true,
    });

    await expect(
      service.changeStage({
        sellerOrderId: SELLER_ORDER,
        storeId: STORE,
        to: "DELIVERED",
      }),
    ).rejects.toThrow("ledger unavailable");

    expect(didCommit()).toBe(false);
    expect(updates).toHaveLength(0);
    expect(events).toHaveLength(0);
  });

  it("bills against when delivery happened, not when it was processed", async () => {
    // Settlement periods are cut on the business event. A delivery confirmed
    // on Sunday and processed on Monday belongs in Sunday's week.
    const delivered = new Date("2026-12-21T18:30:00.000Z");
    const { service, earned, events } = fakes(atStage.dispatched);

    await service.confirmDelivery({
      sellerOrderId: SELLER_ORDER,
      storeId: STORE,
      deliveredAt: delivered,
    });

    expect(earned[0].occurredAt).toBe(delivered);
    expect(events[0].occurredAt).toBe(delivered);
  });

  it("falls back to now when no time is given", async () => {
    const before = Date.now();
    const { service, earned } = fakes(atStage.dispatched);

    await service.confirmDelivery({
      sellerOrderId: SELLER_ORDER,
      storeId: STORE,
    });

    expect(earned[0].occurredAt.getTime()).toBeGreaterThanOrEqual(before);
  });
});

describe("FulfilmentService.recordReturn", () => {
  it("reverses the fee on a delivered order that came back", async () => {
    const { service, updates, reversals } = fakes(atStage.delivered);

    await service.recordReturn({
      sellerOrderId: SELLER_ORDER,
      storeId: STORE,
      reason: "Buyer refused the goods",
    });

    expect(updates[0]).toMatchObject({ status: OrderStatus.REFUNDED });
    expect(reversals).toEqual([
      { sellerOrderId: SELLER_ORDER, reason: "Buyer refused the goods" },
    ]);
  });

  it("refuses to return an order that was never delivered", async () => {
    const { service, reversals } = fakes(atStage.processing);
    await expect(
      service.recordReturn({
        sellerOrderId: SELLER_ORDER,
        storeId: STORE,
        reason: "Changed their mind",
      }),
    ).rejects.toThrow(BadRequestException);
    expect(reversals).toHaveLength(0);
  });
});
