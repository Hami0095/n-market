import { NotFoundException } from "@nestjs/common";
import { OrderStatus, PaymentStatus } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import type { FulfilmentService } from "./fulfilment.service";
import { SellerOrdersService } from "./seller-orders.service";
import { SHIPMENT_STAGE } from "./seller-order-stage";

const STORE = "11111111-1111-1111-1111-111111111111";

/** A stand-in for a Prisma Decimal column. */
const decimal = (value: number) =>
  ({ toNumber: () => value }) as unknown as never;

type RowOptions = {
  status?: OrderStatus;
  shipmentStatus?: string | null;
  completedAt?: Date | null;
  paymentStatus?: PaymentStatus;
  amount?: number;
  platformFee?: number | null;
  items?: Array<{ price: number; quantity: number; perUnitMinor: bigint }>;
  events?: Array<{ status: string; occurredAt: Date; details?: unknown }>;
  cancelledReason?: string | null;
};

function row(options: RowOptions = {}) {
  const items = options.items ?? [
    { price: 900, quantity: 2, perUnitMinor: 100n },
  ];

  return {
    id: "seller-order-1",
    storeId: STORE,
    status: options.status ?? OrderStatus.PENDING,
    completedAt: options.completedAt ?? null,
    shipment:
      options.shipmentStatus == null
        ? null
        : {
            status: options.shipmentStatus,
            carrier: "TCS",
            trackingNumber: "TCS-99",
            events: options.events ?? [],
          },
    payment:
      options.platformFee === null
        ? null
        : {
            status: options.paymentStatus ?? PaymentStatus.PENDING,
            amount: decimal(options.amount ?? 2_050),
            platformFee: decimal(options.platformFee ?? 252),
          },
    items: items.map((item, index) => ({
      id: `item-${index}`,
      quantity: item.quantity,
      purchasePriceSnapshot: decimal(item.price),
      commissionPerUnitMinor: item.perUnitMinor,
      productNameSnapshot: "Khussa",
      skuSnapshot: "SKU-1",
      variantSnapshot: {
        name: "Size 40",
        productId: "product-1",
        productSlug: "khussa",
        imageUrl: "https://example.test/a.jpg",
      },
    })),
    order: {
      reference: "MK-30914",
      currency: "PKR",
      paymentMethod: "COD",
      createdAt: new Date("2026-12-20T09:00:00.000Z"),
      fullName: "A Buyer",
      phone: "+923001234567",
      email: null,
      addressLine1: "1 Street",
      addressLine2: null,
      city: "Karachi",
      province: "Sindh",
      postalCode: null,
      deliveryInstructions: "Ring twice",
      cancelledReason: options.cancelledReason ?? null,
      cancelledAt: null,
    },
  };
}

function fakes(rows: ReturnType<typeof row>[] = [row()]) {
  const queries: Array<Record<string, unknown>> = [];
  const changes: Array<Record<string, unknown>> = [];

  const prisma = {
    sellerOrder: {
      findMany: async (args: { where: Record<string, unknown> }) => {
        queries.push(args.where);
        return rows;
      },
      findFirst: async (args: { where: Record<string, unknown> }) => {
        queries.push(args.where);
        return rows[0] ?? null;
      },
    },
    store: {
      findUnique: async () => ({
        id: STORE,
        name: "Desi Casa",
        slug: "desi-casa",
        logoUrl: null,
      }),
    },
  };

  const fulfilment = {
    changeStage: async (input: Record<string, unknown>) => {
      changes.push(input);
      return {
        sellerOrderId: "seller-order-1",
        stage: input.to,
        ledgerTransactionId: null,
      };
    },
    confirmDelivery: async () => ({
      sellerOrderId: "seller-order-1",
      stage: "DELIVERED" as const,
      ledgerTransactionId: "ledger-1",
    }),
  };

  return {
    service: new SellerOrdersService(
      prisma as unknown as PrismaService,
      fulfilment as unknown as FulfilmentService,
    ),
    queries,
    changes,
  };
}

describe("SellerOrdersService.list", () => {
  it("scopes every query to the seller's own store", async () => {
    // Scoped in the query rather than filtered afterwards, so another store's
    // order is never read in the first place.
    const { service, queries } = fakes();
    await service.list(STORE);
    expect(queries[0]).toMatchObject({ storeId: STORE });
  });

  it("searches by reference", async () => {
    const { service, queries } = fakes();
    await service.list(STORE, { query: " mk-309 " });
    expect(queries[0]).toMatchObject({
      order: { reference: { contains: "mk-309", mode: "insensitive" } },
    });
  });

  it("filters on the derived stage", async () => {
    const { service } = fakes([
      row(),
      row({
        status: OrderStatus.CONFIRMED,
        shipmentStatus: SHIPMENT_STAGE.PACKING,
      }),
    ]);

    expect(await service.list(STORE, { stage: "PROCESSING" })).toHaveLength(1);
    expect(await service.list(STORE, { stage: "NEW" })).toHaveLength(1);
    expect(await service.list(STORE)).toHaveLength(2);
  });

  it("names the seller's own store on each order", async () => {
    const { service } = fakes();
    const [summary] = await service.list(STORE);
    expect(summary.store).toEqual({
      id: STORE,
      name: "Desi Casa",
      username: "desi-casa",
      logoUrl: null,
    });
  });
});

describe("SellerOrdersService totals", () => {
  it("reports the seller's own share, not the whole order", async () => {
    // Two items at PKR 900 is PKR 1,800 of goods; the payment collected
    // PKR 2,050 for this seller and the platform kept PKR 252 of it, so
    // PKR 250 of that was the delivery it allocated and PKR 2 the commission.
    const { service } = fakes();
    const [summary] = await service.list(STORE);

    expect(summary.totals).toEqual({
      subtotal: { amount: "1800.00", currency: "PKR" },
      deliveryFee: { amount: "250.00", currency: "PKR" },
      platformFee: { amount: "252.00", currency: "PKR" },
      discount: { amount: "0.00", currency: "PKR" },
      total: { amount: "2050.00", currency: "PKR" },
    });
  });

  it("adds up: goods plus delivery is what the buyer was charged", async () => {
    const { service } = fakes();
    const [summary] = await service.list(STORE);
    expect(
      Number(summary.totals.subtotal.amount) +
        Number(summary.totals.deliveryFee.amount),
    ).toBe(Number(summary.totals.total.amount));
  });

  it("keeps the paisa rather than rounding them away", async () => {
    // A commission of PKR 1 an item makes the paisa meaningful.
    const { service } = fakes([
      row({
        items: [{ price: 3_296.97, quantity: 1, perUnitMinor: 100n }],
        amount: 3_296.97,
        platformFee: 96.97,
      }),
    ]);

    const [summary] = await service.list(STORE);
    expect(summary.totals.subtotal.amount).toBe("3296.97");
    expect(summary.totals.platformFee.amount).toBe("96.97");
  });

  it("never reports a negative delivery share", async () => {
    // If the snapshots disagree, showing a negative figure would be worse than
    // showing nothing; billing refuses separately.
    const { service } = fakes([
      row({
        items: [{ price: 900, quantity: 50, perUnitMinor: 100n }],
        platformFee: 1,
      }),
    ]);

    const [summary] = await service.list(STORE);
    expect(Number(summary.totals.deliveryFee.amount)).toBeGreaterThanOrEqual(0);
  });

  it("falls back to the goods when there is no payment behind the order", async () => {
    const { service } = fakes([row({ platformFee: null })]);
    const [summary] = await service.list(STORE);
    expect(summary.totals.total.amount).toBe("1800.00");
    expect(summary.paymentStatus).toBe("PENDING");
  });
});

describe("SellerOrdersService.get", () => {
  it("refuses a reference that belongs to another store", async () => {
    const { service } = fakes([]);
    await expect(service.get(STORE, "MK-30914")).rejects.toThrow(
      NotFoundException,
    );
  });

  it("returns the items as they were sold, not as the product is now", async () => {
    const { service } = fakes();
    const detail = await service.get(STORE, "MK-30914");

    expect(detail.items).toEqual([
      {
        id: "item-0",
        productId: "product-1",
        productSlug: "khussa",
        name: "Khussa",
        variantName: "Size 40",
        sku: "SKU-1",
        unitPrice: { amount: "900.00", currency: "PKR" },
        quantity: 2,
        lineTotal: { amount: "1800.00", currency: "PKR" },
        imageUrl: "https://example.test/a.jpg",
      },
    ]);
  });

  it("gives the buyer's details and the delivery address", async () => {
    const { service } = fakes();
    const detail = await service.get(STORE, "MK-30914");

    expect(detail.customer).toEqual({
      name: "A Buyer",
      phone: "+923001234567",
      email: null,
    });
    expect(detail.delivery.instructions).toBe("Ring twice");
    expect(detail.delivery.trackingNumber).toBe(null);
  });

  it("carries the courier and tracking number once there is a consignment", async () => {
    const { service } = fakes([
      row({
        status: OrderStatus.CONFIRMED,
        shipmentStatus: SHIPMENT_STAGE.DISPATCHED,
      }),
    ]);

    const detail = await service.get(STORE, "MK-30914");
    expect(detail.delivery).toMatchObject({
      courier: "TCS",
      trackingNumber: "TCS-99",
    });
  });

  it("times the ladder from what happened, not from where it ended up", async () => {
    const { service } = fakes([
      row({
        status: OrderStatus.FULFILLED,
        shipmentStatus: SHIPMENT_STAGE.DELIVERED,
        events: [
          {
            status: "ACCEPTED",
            occurredAt: new Date("2026-12-20T10:00:00.000Z"),
          },
          {
            status: "PROCESSING",
            occurredAt: new Date("2026-12-20T12:00:00.000Z"),
          },
          {
            status: "DELIVERED",
            occurredAt: new Date("2026-12-22T15:00:00.000Z"),
          },
        ],
      }),
    ]);

    const detail = await service.get(STORE, "MK-30914");
    const timed = Object.fromEntries(
      detail.timeline.map((entry) => [entry.status, entry.occurredAt]),
    );

    expect(timed.NEW).toBe("2026-12-20T09:00:00.000Z");
    expect(timed.ACCEPTED).toBe("2026-12-20T10:00:00.000Z");
    expect(timed.PROCESSING).toBe("2026-12-20T12:00:00.000Z");
    expect(timed.DELIVERED).toBe("2026-12-22T15:00:00.000Z");
    // Never dispatched and never closed: no time invented for either.
    expect(timed.DISPATCHED).toBeNull();
    expect(timed.COMPLETED).toBeNull();
  });

  it("has no cancellation block on an order that was not cancelled", async () => {
    const { service } = fakes();
    expect((await service.get(STORE, "MK-30914")).cancellation).toBeNull();
  });

  it("explains a cancellation from the event that recorded it", async () => {
    const { service } = fakes([
      row({
        status: OrderStatus.CANCELLED,
        shipmentStatus: SHIPMENT_STAGE.CANCELLED,
        events: [
          {
            status: "CANCELLED",
            occurredAt: new Date("2026-12-21T08:00:00.000Z"),
            details: { reason: "Out of stock after all" },
          },
        ],
      }),
    ]);

    const detail = await service.get(STORE, "MK-30914");
    expect(detail.cancellation).toMatchObject({
      reason: "Out of stock after all",
      cancelledAt: "2026-12-21T08:00:00.000Z",
    });
  });

  it("shows a returned order as cancelled, which is all the portal knows", async () => {
    const { service } = fakes([row({ status: OrderStatus.REFUNDED })]);
    const detail = await service.get(STORE, "MK-30914");
    expect(detail.status).toBe("CANCELLED");
  });
});

describe("SellerOrdersService.changeStage", () => {
  it("passes the transition on and returns the order as it now stands", async () => {
    const { service, changes } = fakes();

    const detail = await service.changeStage(STORE, "MK-30914", "DISPATCHED", {
      courier: "TCS",
      trackingNumber: "TCS-99",
    });

    expect(changes[0]).toMatchObject({
      sellerOrderId: "seller-order-1",
      storeId: STORE,
      to: "DISPATCHED",
      courier: "TCS",
      trackingNumber: "TCS-99",
    });
    // Re-read rather than assembled from the request, so the caller renders
    // the order's real state instead of the one it asked for.
    expect(detail.reference).toBe("MK-30914");
  });

  it("refuses to move an order belonging to another store", async () => {
    const { service, changes } = fakes([]);
    await expect(
      service.changeStage(STORE, "MK-30914", "ACCEPTED"),
    ).rejects.toThrow(NotFoundException);
    expect(changes).toHaveLength(0);
  });
});
