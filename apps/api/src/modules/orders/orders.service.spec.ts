import { OrderStatus, PaymentStatus } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import type { SellerTradingStatusService } from "../billing/seller-trading-status.service";
import type { CheckoutService, PricedLine } from "../checkout/checkout.service";
import { OrdersService } from "./orders.service";

/**
 * Placing an order.
 *
 * What matters here is that a basket is turned into one charge per seller,
 * for that seller's own share, and that those charges add back up to the
 * order total. A basket that charges a different sum than the order records
 * either overcharges the buyer or leaves the platform short.
 */

/** A stand-in for a Prisma Decimal column. */
function decimal(value: number) {
  return {
    toNumber: () => value,
    toFixed: (digits = 2) => value.toFixed(digits),
  } as unknown as never;
}

function line(storeId: string, unitPrice: number, quantity = 1): PricedLine {
  return {
    variantId: `variant-${storeId}-${unitPrice}`,
    productId: `product-${storeId}`,
    productSlug: "slug",
    productName: "Khussa",
    sku: "SKU",
    variantName: null,
    imageUrl: null,
    unitPrice,
    quantity,
    store: {
      id: storeId,
      name: `Store ${storeId}`,
      slug: storeId,
      logoUrl: null,
    },
  };
}

function build(
  lines: PricedLine[],
  deliveryFee = 250,
  blockedStores: string[] = [],
) {
  const created: Record<string, unknown>[] = [];
  const items: Record<string, unknown>[] = [];
  const subtotal = lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);

  const sellerOrders = [...new Set(lines.map((l) => l.store.id))].map(
    (storeId) => ({ id: `so-${storeId}`, storeId }),
  );

  const tx = {
    order: {
      create: jest.fn(async () => ({
        id: "order-1",
        sellerOrders,
        items: [],
      })),
      findUniqueOrThrow: jest.fn(async () => ({
        id: "order-1",
        reference: "MK-1",
        status: OrderStatus.PENDING,
        currency: "PKR",
        createdAt: new Date("2026-12-24T00:00:00.000Z"),
        paymentMethod: "CARD",
        fullName: "A Buyer",
        phone: "+923001234567",
        email: null,
        addressLine1: "1 Street",
        addressLine2: null,
        city: "Karachi",
        province: "Sindh",
        postalCode: null,
        deliveryInstructions: null,
        cancelledReason: null,
        cancelledAt: null,
        subtotal: decimal(subtotal),
        deliveryFee: decimal(deliveryFee),
        platformFee: decimal(0),
        discount: decimal(0),
        total: decimal(subtotal + deliveryFee),
        items: [],
        payments: [],
        sellerOrders,
      })),
    },
    orderItem: {
      createMany: jest.fn(async (args: { data: unknown[] }) =>
        items.push(...(args.data as Record<string, unknown>[])),
      ),
    },
    payment: {
      createMany: jest.fn(async (args: { data: unknown[] }) =>
        created.push(...(args.data as Record<string, unknown>[])),
      ),
    },
    inventory: { updateMany: jest.fn(async () => ({ count: 1 })) },
  };

  const prisma = {
    $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
    order: {
      findFirst: jest.fn(async () => null),
      count: jest.fn(async () => 0),
    },
    store: { findUnique: jest.fn(async () => null) },
  } as unknown as PrismaService;

  const checkout = {
    priceLines: jest.fn(async () => lines),
    calcTotals: jest.fn(() => ({
      subtotal,
      deliveryFee,
      platformFee: 0,
      discount: 0,
      total: subtotal + deliveryFee,
    })),
  } as unknown as CheckoutService;

  /**
   * The credit gate. Allows everything by default, because enforcement is off
   * unless a deployment opts in; the tests that care set `blockedStores`.
   */
  const trading = {
    blocked: async (storeIds: readonly string[]) =>
      storeIds
        .filter((storeId) => blockedStores.includes(storeId))
        .map((storeId) => ({
          storeId,
          reason: "This shop is not taking orders at the moment.",
        })),
  } as unknown as SellerTradingStatusService;

  return {
    service: new OrdersService(prisma, checkout, trading),
    created,
    items,
    tx,
  };
}

/**
 * A non-empty cart.
 *
 * placeOrder refuses an empty one before pricing, and the priced lines each
 * test cares about come from the checkout double, so the contents here only
 * have to exist.
 */
const cartInput = [{ productId: "product-a", variantId: null, quantity: 1 }];

const checkoutInput = {
  fullName: "A Buyer",
  phone: "+923001234567",
  email: null,
  addressLine1: "1 Street",
  addressLine2: null,
  city: "Karachi",
  province: "Sindh",
  postalCode: null,
  deliveryInstructions: null,
  paymentMethod: "CARD",
};

describe("placeOrder", () => {
  it("creates one payment per seller, attached to that seller's order", async () => {
    const { service, created } = build([line("a", 900), line("b", 300)]);

    await service.placeOrder("user-1", {
      lines: cartInput,
      checkout: checkoutInput,
    });

    expect(created).toHaveLength(2);
    expect(created.map((p) => p.sellerOrderId)).toEqual(["so-a", "so-b"]);
    expect(created.every((p) => p.status === PaymentStatus.PENDING)).toBe(true);
  });

  it("charges each seller their own goods plus a share of delivery", async () => {
    const { service, created } = build([line("a", 900), line("b", 300)], 200);

    await service.placeOrder("user-1", {
      lines: cartInput,
      checkout: checkoutInput,
    });

    // 900 + 150 and 300 + 50: delivery split in proportion to the goods.
    expect(created.map((p) => p.amount)).toEqual(["1050.00", "350.00"]);
  });

  it("charges exactly the order total, never more or less", async () => {
    const { service, created } = build(
      [line("a", 333.33), line("b", 19.99), line("c", 0.01)],
      7.77,
    );

    await service.placeOrder("user-1", {
      lines: cartInput,
      checkout: checkoutInput,
    });

    const charged = created.reduce(
      (sum, p) => sum + Math.round(Number(p.amount) * 100),
      0,
    );
    const expected = Math.round((333.33 + 19.99 + 0.01 + 7.77) * 100);
    expect(charged).toBe(expected);
  });

  it("records what the platform keeps on each payment", async () => {
    const { service, created } = build([line("a", 1000, 3)], 100);

    await service.placeOrder("user-1", {
      lines: cartInput,
      checkout: checkoutInput,
    });

    // PKR 1 for each of three items, plus the delivery the platform allocated.
    expect(created[0].platformFee).toBe("103.00");
    expect(created[0].amount).toBe("3100.00");
  });

  it("charges the configured rate rather than the default", async () => {
    process.env.PLATFORM_COMMISSION_PER_ITEM_MINOR = "250";
    try {
      const { service, created } = build([line("a", 1000, 2)], 0);

      await service.placeOrder("user-1", {
        lines: cartInput,
        checkout: checkoutInput,
      });

      expect(created[0].platformFee).toBe("5.00");
    } finally {
      delete process.env.PLATFORM_COMMISSION_PER_ITEM_MINOR;
    }
  });

  it("takes no commission when the rate is set to nothing", async () => {
    process.env.PLATFORM_COMMISSION_PER_ITEM_MINOR = "0";
    try {
      const { service, created } = build([line("a", 1000)], 0);

      await service.placeOrder("user-1", {
        lines: cartInput,
        checkout: checkoutInput,
      });

      expect(created[0].platformFee).toBe("0.00");
    } finally {
      delete process.env.PLATFORM_COMMISSION_PER_ITEM_MINOR;
    }
  });

  it("refuses to place an order when the configured rate is malformed", async () => {
    // Better to fail the checkout than to bill every seller the wrong amount.
    process.env.PLATFORM_COMMISSION_PER_ITEM_MINOR = "not-a-number";
    try {
      const { service } = build([line("a", 1000)], 0);

      await expect(
        service.placeOrder("user-1", {
          lines: cartInput,
          checkout: checkoutInput,
        }),
      ).rejects.toThrow(/whole number of minor units/);
    } finally {
      delete process.env.PLATFORM_COMMISSION_PER_ITEM_MINOR;
    }
  });

  it("attaches each item to the seller fulfilling it, with the rate it was sold at", async () => {
    const { service, items } = build([line("a", 900, 2), line("b", 300)], 0);

    await service.placeOrder("user-1", {
      lines: cartInput,
      checkout: checkoutInput,
    });

    expect(
      items.map((item) => [item.sellerOrderId, item.commissionPerUnitMinor]),
    ).toEqual([
      ["so-a", 100],
      ["so-b", 100],
    ]);
  });

  it("marks a cash order's payments as cash, not as an online charge", async () => {
    const { service, created } = build([line("a", 500)]);

    await service.placeOrder("user-1", {
      lines: cartInput,
      checkout: { ...checkoutInput, paymentMethod: "COD" },
    });

    expect(created[0].provider).toBe("COD");
  });

  it("combines a seller's several lines into one charge", async () => {
    const { service, created } = build(
      [line("a", 100), line("b", 50), line("a", 200, 2)],
      0,
    );

    expect(created).toHaveLength(0);
    await service.placeOrder("user-1", {
      lines: cartInput,
      checkout: checkoutInput,
    });

    expect(created).toHaveLength(2);
    expect(created[0].amount).toBe("500.00");
    expect(created[1].amount).toBe("50.00");
  });
});

describe("placeOrder and a seller's credit standing", () => {
  const basket = () => [line("store-a", 1000), line("store-b", 500)];

  const checkoutInput = {
    fullName: "A Buyer",
    phone: "+923001234567",
    email: null,
    addressLine1: "1 Example Road",
    addressLine2: null,
    city: "Lahore",
    province: "Punjab",
    postalCode: null,
    deliveryInstructions: null,
    paymentMethod: "COD",
  };

  it("places the order when no seller is blocked", async () => {
    // Enforcement is off by default, so this is the ordinary path.
    const { service } = build(basket());

    await expect(
      service.placeOrder("buyer-1", {
        lines: [{ productId: "p1", variantId: null, quantity: 1 }],
        checkout: checkoutInput,
      }),
    ).resolves.toBeDefined();
  });

  it("refuses the basket before writing anything when a seller is blocked", async () => {
    // Checked before the transaction, so no stock is reserved and no order
    // row exists for a sale that is not going to happen.
    const { service, created } = build(basket(), 250, ["store-a"]);

    await expect(
      service.placeOrder("buyer-1", {
        lines: [{ productId: "p1", variantId: null, quantity: 1 }],
        checkout: checkoutInput,
      }),
    ).rejects.toThrow(/not taking orders/);

    expect(created).toHaveLength(0);
  });

  it("does not tell the buyer what the shop owes", async () => {
    // A shopper has no business being handed another business's financial
    // position, so the message says nothing about money.
    const { service } = build(basket(), 250, ["store-a"]);

    await expect(
      service.placeOrder("buyer-1", {
        lines: [{ productId: "p1", variantId: null, quantity: 1 }],
        checkout: checkoutInput,
      }),
    ).rejects.toThrow(/^(?!.*(owes|limit|PKR|outstanding)).*$/);
  });

  it("names the problem once when several shops are blocked", async () => {
    const { service } = build(basket(), 250, ["store-a", "store-b"]);

    await expect(
      service.placeOrder("buyer-1", {
        lines: [{ productId: "p1", variantId: null, quantity: 1 }],
        checkout: checkoutInput,
      }),
    ).rejects.toThrow(/Some shops in your basket/);
  });
});
