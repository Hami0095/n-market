import { Test, type TestingModule } from "@nestjs/testing";
import {
  PAYOUT_PROVIDER,
  type PayoutProvider,
} from "../../infrastructure/providers/payout-provider.interface";
import {
  MarketNotServedError,
  ProviderMarketRouter,
} from "../../infrastructure/providers/provider-market-router";
import { PaymentsModule } from "./payments.module";

/**
 * Wiring the money boundary.
 *
 * The behaviour worth protecting: an unconfigured deployment refuses to take
 * money rather than simulating it, the mock is reachable only when asked for
 * by name, and no disbursement provider is registered at all — because none is
 * approved to pay a seller in this platform's market.
 */

async function compileWith<T>(
  env: Record<string, string | undefined>,
  read: (moduleRef: TestingModule) => T,
): Promise<T> {
  const previous = { ...process.env };
  // The module pulls in AuthModule, which refuses to start without a real
  // signing secret. That guard is worth having, so the test supplies one
  // rather than the module loosening it.
  process.env.JWT_SECRET = "a".repeat(32);
  // Assigning `undefined` into process.env stores the string "undefined",
  // which is truthy, so an unset variable has to be deleted.
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  try {
    const moduleRef = await Test.createTestingModule({
      imports: [PaymentsModule],
    }).compile();
    try {
      // Read before closing: the values are plain objects and outlive the
      // module, but the module holds a database connection that must not.
      return read(moduleRef);
    } finally {
      await moduleRef.close();
    }
  } finally {
    process.env = previous;
  }
}

const routerWith = (env: Record<string, string | undefined>) =>
  compileWith(env, (moduleRef) => moduleRef.get(ProviderMarketRouter));

const payoutProvidersWith = (env: Record<string, string | undefined>) =>
  compileWith(env, (moduleRef) =>
    moduleRef.get<PayoutProvider[]>(PAYOUT_PROVIDER),
  );

describe("PaymentsModule", () => {
  it("routes collection to the mock when it is asked for by name", async () => {
    const router = await routerWith({
      PAYMENT_PROVIDER: "mock",
    });

    expect(
      router.collectionProviderFor({
        buyerCountry: "PK",
        currency: "PKR",
        method: "CARD",
      }).name,
    ).toBe("mock");
  });

  it("refuses every market when no collection provider is configured", async () => {
    const router = await routerWith({
      PAYMENT_PROVIDER: undefined,
    });

    expect(() =>
      router.collectionProviderFor({
        buyerCountry: "IE",
        currency: "EUR",
        method: "CARD",
      }),
    ).toThrow(MarketNotServedError);
  });

  it("still cannot pay a seller in Pakistan, however it is configured", async () => {
    const router = await routerWith({
      PAYMENT_PROVIDER: "mock",
    });

    expect(router.servesEndToEnd("PK", "PKR")).toBe(false);
    expect(() =>
      router.payoutRouteFor({ sellerCountry: "PK", currency: "PKR" }),
    ).toThrow(/pay out to PK in PKR/);
  });

  it("registers no disbursement provider, so no seller looks payable", async () => {
    const providers = await payoutProvidersWith({
      PAYMENT_PROVIDER: undefined,
    });

    // No provider is approved to disburse to a Pakistani seller. An empty list
    // is the honest state: sellers are settled from the ledger, and anything
    // registered here would imply a payout path that does not exist.
    expect(providers).toHaveLength(0);
  });

  it("offers the mock for disbursement only when asked for by name", async () => {
    const providers = await payoutProvidersWith({ PAYMENT_PROVIDER: "mock" });

    expect(providers.map((p) => p.name)).toEqual(["mock"]);
  });
});
