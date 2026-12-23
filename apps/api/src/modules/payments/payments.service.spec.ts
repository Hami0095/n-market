import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { OrderStatus, PaymentStatus } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import type { PaymentProvider } from "../../infrastructure/providers/payment-provider.interface";
import { ProviderMarketRouter } from "../../infrastructure/providers/provider-market-router";
import { PaymentsService } from "./payments.service";

/**
 * Paying for an order.
 *
 * The behaviour worth protecting: the price comes from the order and never
 * from the caller, an order cannot be paid by someone who does not own it,
 * an unsigned webhook changes nothing, and a provider's retry does not mark
 * the same order paid twice.
 */

function decimal(value: string) {
  return { toFixed: () => value } as unknown as never;
}

function provider(overrides: Partial<PaymentProvider> = {}): PaymentProvider {
  return {
    name: "stripe",
    configured: true,
    capabilities: {
      countries: ["PK"],
      currencies: ["PKR"],
      methods: ["CARD"],
      localAcquiring: false,
    },
    createIntent: jest.fn().mockResolvedValue({
      providerReference: "pi_1",
      status: "PENDING",
      clientAction: { kind: "NONE" },
    }),
    verifyStatus: jest.fn(),
    refund: jest.fn(),
    verifyWebhook: jest.fn(),
    ...overrides,
  };
}

function order(overrides: Record<string, unknown> = {}) {
  return {
    id: "order-1",
    customerId: "user-1",
    status: OrderStatus.PENDING,
    currency: "PKR",
    city: "Karachi",
    paymentMethod: "CARD",
    total: decimal("1200.00"),
    payments: [{ id: "payment-1", status: PaymentStatus.PENDING }],
    ...overrides,
  };
}

function prismaDouble(overrides: Record<string, unknown> = {}) {
  const tx = {
    payment: { update: jest.fn() },
    paymentTransaction: { create: jest.fn() },
    order: { update: jest.fn() },
  };
  return {
    double: {
      order: { findUnique: jest.fn().mockResolvedValue(order()) },
      paymentTransaction: {
        create: jest.fn(),
        // Two different lookups share this model. startPayment asks whether
        // this intent was already recorded, selecting only the id; the webhook
        // handler asks which payment an intent belongs to. Answering "no prior
        // attempt" by default keeps the startPayment cases unaffected.
        findFirst: jest.fn(async (args: { where?: { paymentId?: string } }) =>
          args?.where?.paymentId
            ? null
            : { paymentId: "payment-1", payment: { orderId: "order-1" } },
        ),
      },
      $executeRaw: jest.fn().mockResolvedValue(1),
      $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
      ...overrides,
    } as unknown as PrismaService,
    tx,
  };
}

function build(
  prisma: PrismaService,
  providers: PaymentProvider[] = [provider()],
) {
  return new PaymentsService(
    prisma,
    new ProviderMarketRouter(providers, []),
    providers,
  );
}

describe("startPayment", () => {
  it("charges the amount on the order, not one from the caller", async () => {
    const { double } = prismaDouble();
    const stripe = provider();
    await build(double, [stripe]).startPayment("user-1", "order-1");

    expect(stripe.createIntent).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: "order-1",
        money: { amount: "1200.00", currency: "PKR" },
      }),
    );
  });

  it("records the provider reference against the payment", async () => {
    const { double } = prismaDouble();
    await build(double).startPayment("user-1", "order-1");

    expect(double.paymentTransaction.create).toHaveBeenCalledWith({
      data: {
        paymentId: "payment-1",
        providerReference: "pi_1",
        status: "PENDING",
      },
    });
  });

  it("does not record the same attempt twice when checkout is replayed", async () => {
    // Stripe answers a replay with the intent it already created, so the
    // attempt is on file and a second row would only duplicate it.
    const { double } = prismaDouble();
    (
      double.paymentTransaction.findFirst as unknown as jest.Mock
    ).mockResolvedValue({ id: "transaction-1" });

    await build(double).startPayment("user-1", "order-1");

    expect(double.paymentTransaction.create).not.toHaveBeenCalled();
  });

  it("will not pay an order belonging to someone else", async () => {
    const { double } = prismaDouble({
      order: {
        findUnique: jest.fn().mockResolvedValue(order({ customerId: "other" })),
      },
    });

    await expect(
      build(double).startPayment("user-1", "order-1"),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("answers the same way for a missing order, revealing nothing", async () => {
    const { double } = prismaDouble({
      order: { findUnique: jest.fn().mockResolvedValue(null) },
    });

    await expect(
      build(double).startPayment("user-1", "order-1"),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("refuses an order that is already paid", async () => {
    const { double } = prismaDouble({
      order: {
        findUnique: jest.fn().mockResolvedValue(
          order({
            payments: [{ id: "payment-1", status: PaymentStatus.PAID }],
          }),
        ),
      },
    });

    await expect(
      build(double).startPayment("user-1", "order-1"),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("refuses a cash-on-delivery order", async () => {
    const { double } = prismaDouble({
      order: {
        findUnique: jest
          .fn()
          .mockResolvedValue(order({ paymentMethod: "COD" })),
      },
    });

    await expect(
      build(double).startPayment("user-1", "order-1"),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("refuses a cancelled order", async () => {
    const { double } = prismaDouble({
      order: {
        findUnique: jest
          .fn()
          .mockResolvedValue(order({ status: OrderStatus.CANCELLED })),
      },
    });

    await expect(
      build(double).startPayment("user-1", "order-1"),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("says payment is unavailable when no provider serves the market", async () => {
    const { double } = prismaDouble();
    const unconfigured = provider({ configured: false });

    await expect(
      build(double, [unconfigured]).startPayment("user-1", "order-1"),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

/** A payment attempt old enough that a webhook should already have landed. */
function staleAttempt(overrides: Record<string, unknown> = {}) {
  return {
    providerReference: "pi_1",
    paymentId: "payment-1",
    payment: {
      orderId: "order-1",
      order: { currency: "PKR", total: decimal("6600.00") },
    },
    ...overrides,
  };
}

describe("reconcilePending", () => {
  function reconcilable(attempts: unknown[], prov: PaymentProvider) {
    const { double, tx } = prismaDouble();
    (
      double.paymentTransaction as unknown as {
        findMany: jest.Mock;
      }
    ).findMany = jest.fn().mockResolvedValue(attempts);
    return { service: build(double, [prov]), double, tx };
  }

  it("confirms an order the provider says was paid", async () => {
    const stripe = provider({
      verifyStatus: jest.fn().mockResolvedValue({
        status: PaymentStatus.PAID,
        settled: { amount: "6600.00", currency: "PKR" },
      }),
    });
    const { service, tx } = reconcilable([staleAttempt()], stripe);

    const summary = await service.reconcilePending();

    expect(summary).toMatchObject({ examined: 1, confirmed: 1 });
    expect(tx.payment.update).toHaveBeenCalledWith({
      where: { id: "payment-1" },
      data: { status: PaymentStatus.PAID },
    });
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: "order-1" },
      data: { status: OrderStatus.CONFIRMED },
    });
  });

  it("refuses to confirm when the settled amount is not the order's", async () => {
    const stripe = provider({
      verifyStatus: jest.fn().mockResolvedValue({
        status: PaymentStatus.PAID,
        settled: { amount: "60.00", currency: "PKR" },
      }),
    });
    const { service, tx } = reconcilable([staleAttempt()], stripe);

    const summary = await service.reconcilePending();

    expect(summary).toMatchObject({ examined: 1, confirmed: 0, mismatched: 1 });
    expect(tx.order.update).not.toHaveBeenCalled();
    expect(tx.payment.update).not.toHaveBeenCalled();
  });

  it("leaves an attempt the provider still calls pending", async () => {
    const stripe = provider({
      verifyStatus: jest
        .fn()
        .mockResolvedValue({ status: PaymentStatus.PENDING, settled: null }),
    });
    const { service, tx } = reconcilable([staleAttempt()], stripe);

    const summary = await service.reconcilePending();

    expect(summary).toMatchObject({ stillPending: 1, confirmed: 0 });
    expect(tx.payment.update).not.toHaveBeenCalled();
  });

  it("examines a payment once even when checkout was replayed", async () => {
    const stripe = provider({
      verifyStatus: jest.fn().mockResolvedValue({
        status: PaymentStatus.PAID,
        settled: { amount: "6600.00", currency: "PKR" },
      }),
    });
    const { service } = reconcilable(
      [staleAttempt(), staleAttempt(), staleAttempt()],
      stripe,
    );

    const summary = await service.reconcilePending();

    expect(summary).toMatchObject({ examined: 1, confirmed: 1 });
    expect(stripe.verifyStatus).toHaveBeenCalledTimes(1);
  });

  it("reports a provider it cannot reach instead of failing the run", async () => {
    const stripe = provider({
      verifyStatus: jest.fn().mockRejectedValue(new Error("network down")),
    });
    const { service, tx } = reconcilable([staleAttempt()], stripe);

    const summary = await service.reconcilePending();

    expect(summary).toMatchObject({ unreachable: 1, confirmed: 0 });
    expect(tx.payment.update).not.toHaveBeenCalled();
  });
});

describe("handleWebhook", () => {
  const body = Buffer.from("{}");
  const verified = {
    verified: true as const,
    eventId: "evt_1",
    eventType: "payment_intent.succeeded",
    payload: { id: "pi_1" },
  };

  it("changes nothing when the signature does not verify", async () => {
    const { double } = prismaDouble();
    const stripe = provider({
      verifyWebhook: jest
        .fn()
        .mockReturnValue({ verified: false, reason: "bad signature" }),
    });

    await expect(
      build(double, [stripe]).handleWebhook("stripe", body, {}),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(double.$executeRaw).not.toHaveBeenCalled();
    expect(double.$transaction).not.toHaveBeenCalled();
  });

  it("marks the payment paid and confirms the order", async () => {
    const { double, tx } = prismaDouble();
    const stripe = provider({
      verifyWebhook: jest.fn().mockReturnValue(verified),
    });

    const result = await build(double, [stripe]).handleWebhook(
      "stripe",
      body,
      {},
    );

    expect(result).toEqual({ received: true, duplicate: false });
    expect(tx.payment.update).toHaveBeenCalledWith({
      where: { id: "payment-1" },
      data: { status: PaymentStatus.PAID },
    });
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: "order-1" },
      data: { status: OrderStatus.CONFIRMED },
    });
  });

  it("records the payment status, not the provider's event type", async () => {
    const { double, tx } = prismaDouble();
    const stripe = provider({
      verifyWebhook: jest.fn().mockReturnValue(verified),
    });

    await build(double, [stripe]).handleWebhook("stripe", body, {});

    expect(tx.paymentTransaction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ status: PaymentStatus.PAID }),
    });
  });

  it("does nothing the second time the same event arrives", async () => {
    // The claim insert affects no rows, because the event id is already there.
    const { double } = prismaDouble({
      $executeRaw: jest.fn().mockResolvedValue(0),
    });
    const stripe = provider({
      verifyWebhook: jest.fn().mockReturnValue(verified),
    });

    const result = await build(double, [stripe]).handleWebhook(
      "stripe",
      body,
      {},
    );

    expect(result).toEqual({ received: true, duplicate: true });
    expect(double.$transaction).not.toHaveBeenCalled();
  });

  it("records but does not act on an event it does not handle", async () => {
    const { double } = prismaDouble();
    const stripe = provider({
      verifyWebhook: jest
        .fn()
        .mockReturnValue({ ...verified, eventType: "customer.created" }),
    });

    await build(double, [stripe]).handleWebhook("stripe", body, {});
    expect(double.$transaction).not.toHaveBeenCalled();
  });

  it("ignores an event for an intent this platform never created", async () => {
    const { double } = prismaDouble({
      paymentTransaction: {
        create: jest.fn(),
        findFirst: jest.fn().mockResolvedValue(null),
      },
    });
    const stripe = provider({
      verifyWebhook: jest.fn().mockReturnValue(verified),
    });

    await build(double, [stripe]).handleWebhook("stripe", body, {});
    expect(double.$transaction).not.toHaveBeenCalled();
  });

  it("takes the intent id from a charge's payment_intent field", async () => {
    const { double, tx } = prismaDouble();
    const stripe = provider({
      verifyWebhook: jest.fn().mockReturnValue({
        ...verified,
        eventType: "charge.refunded",
        payload: { id: "ch_1", payment_intent: "pi_1" },
      }),
    });

    await build(double, [stripe]).handleWebhook("stripe", body, {});
    expect(tx.payment.update).toHaveBeenCalledWith({
      where: { id: "payment-1" },
      data: { status: PaymentStatus.REFUNDED },
    });
  });

  it("refuses a provider it does not have configured", async () => {
    const { double } = prismaDouble();
    await expect(
      build(double).handleWebhook("paypal", body, {}),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
