import { StripePaymentProvider } from "./stripe-payment.provider";

/**
 * Stripe's collection provider, in the parts that need no network.
 *
 * The behaviour worth protecting: a half-configured provider reports itself
 * unconfigured rather than being routed to, and an unsigned or unverifiable
 * webhook is refused with a reason instead of being trusted.
 */

/**
 * Runs with an altered environment.
 *
 * Assigning `undefined` into `process.env` stores the string "undefined",
 * which is truthy — so an unset variable has to be deleted, not assigned.
 */
function withEnv<T>(env: Record<string, string | undefined>, run: () => T): T {
  const previous = { ...process.env };
  applyEnv(env);
  try {
    return run();
  } finally {
    process.env = previous;
  }
}

function applyEnv(env: Record<string, string | undefined>): void {
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
}

const KEY = "sk_test_notarealkey";
const SECRET = "whsec_notarealsecret";

describe("configuration", () => {
  it("is unconfigured without a secret key", () => {
    withEnv(
      { STRIPE_SECRET_KEY: undefined, STRIPE_WEBHOOK_SECRET: SECRET },
      () => expect(new StripePaymentProvider().configured).toBe(false),
    );
  });

  it("is unconfigured without a webhook secret", () => {
    // A key without a signing secret can take money it cannot then confirm:
    // every webhook would be refused, so orders would never settle.
    withEnv({ STRIPE_SECRET_KEY: KEY, STRIPE_WEBHOOK_SECRET: undefined }, () =>
      expect(new StripePaymentProvider().configured).toBe(false),
    );
  });

  it("is configured with both", () => {
    withEnv({ STRIPE_SECRET_KEY: KEY, STRIPE_WEBHOOK_SECRET: SECRET }, () =>
      expect(new StripePaymentProvider().configured).toBe(true),
    );
  });
});

describe("declared capabilities", () => {
  it("reads buyer countries and presentment currencies from configuration", () => {
    withEnv(
      {
        STRIPE_SECRET_KEY: KEY,
        STRIPE_BUYER_COUNTRIES: "ie, de , pk",
        STRIPE_PRESENTMENT_CURRENCIES: "eur,pkr",
      },
      () => {
        const capabilities = new StripePaymentProvider().capabilities;
        expect(capabilities.countries).toEqual(["IE", "DE", "PK"]);
        expect(capabilities.currencies).toEqual(["EUR", "PKR"]);
      },
    );
  });

  it("never claims local acquiring", () => {
    // An EEA platform charging a South Asian buyer is doing cross-border
    // acceptance, so a local-rails provider must outrank it in the router.
    withEnv({ STRIPE_SECRET_KEY: KEY }, () =>
      expect(new StripePaymentProvider().capabilities.localAcquiring).toBe(
        false,
      ),
    );
  });
});

describe("webhook verification", () => {
  const body = Buffer.from(JSON.stringify({ id: "evt_1" }));

  it("refuses a request with no signature header", () => {
    withEnv({ STRIPE_SECRET_KEY: KEY, STRIPE_WEBHOOK_SECRET: SECRET }, () => {
      const result = new StripePaymentProvider().verifyWebhook(body, {});
      expect(result).toEqual({
        verified: false,
        reason: "No signature header",
      });
    });
  });

  it("refuses when no signing secret is configured", () => {
    withEnv(
      { STRIPE_SECRET_KEY: KEY, STRIPE_WEBHOOK_SECRET: undefined },
      () => {
        const result = new StripePaymentProvider().verifyWebhook(body, {
          "stripe-signature": "t=1,v1=deadbeef",
        });
        expect(result).toEqual({
          verified: false,
          reason: "No webhook secret configured",
        });
      },
    );
  });

  it("refuses a forged signature", () => {
    withEnv({ STRIPE_SECRET_KEY: KEY, STRIPE_WEBHOOK_SECRET: SECRET }, () => {
      const result = new StripePaymentProvider().verifyWebhook(body, {
        "stripe-signature": "t=1,v1=deadbeef",
      });
      expect(result.verified).toBe(false);
    });
  });

  it("does not leak the signing secret in the refusal reason", () => {
    withEnv({ STRIPE_SECRET_KEY: KEY, STRIPE_WEBHOOK_SECRET: SECRET }, () => {
      const result = new StripePaymentProvider().verifyWebhook(body, {
        "stripe-signature": "t=1,v1=deadbeef",
      });
      expect(result.verified).toBe(false);
      if (!result.verified) expect(result.reason).not.toContain(SECRET);
    });
  });
});
