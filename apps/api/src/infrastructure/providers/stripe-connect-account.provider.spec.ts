import { StripeConnectAccountProvider } from "./stripe-connect-account.provider";
import { ConnectCountryNotSupportedError } from "./connect-account.interface";

type Call = {
  body: Record<string, unknown>;
  options?: { idempotencyKey?: string };
};

/**
 * Replaces the Stripe client on a constructed provider.
 *
 * The provider builds its own client from the environment, so there is no seam
 * to inject through. Reaching in here keeps the test about the request body —
 * which is the part that is locked and cannot be changed after an account
 * exists — without a key or a network call.
 */
function withFakeStripe(
  provider: StripeConnectAccountProvider,
  account: Record<string, unknown>,
): { creates: Call[]; sessions: Record<string, unknown>[] } {
  const creates: Call[] = [];
  const sessions: Record<string, unknown>[] = [];
  const fake = {
    v2: {
      core: {
        accounts: {
          create: async (
            body: Record<string, unknown>,
            options?: { idempotencyKey?: string },
          ) => {
            creates.push({ body, options });
            return account;
          },
          retrieve: async () => account,
        },
      },
    },
    accountSessions: {
      create: async (body: Record<string, unknown>) => {
        sessions.push(body);
        return { client_secret: "accs_secret_1", expires_at: 1766000000 };
      },
    },
  };
  (provider as unknown as { client: unknown }).client = fake;
  return { creates, sessions };
}

function activeAccount(status = "active"): Record<string, unknown> {
  return {
    id: "acct_seller_1",
    configuration: {
      recipient: {
        capabilities: {
          stripe_balance: { stripe_transfers: { status } },
        },
      },
    },
    requirements: { entries: [] },
  };
}

describe("StripeConnectAccountProvider", () => {
  const request = {
    storeId: "store-1",
    country: "SE",
    contactEmail: "shop@example.test",
    displayName: "Khussa House",
  };

  it("creates a v2 account with exactly the agreed configuration", async () => {
    const provider = new StripeConnectAccountProvider();
    const { creates } = withFakeStripe(provider, activeAccount());

    await provider.createAccount(request);

    expect(creates).toHaveLength(1);
    const body = creates[0].body;
    // These cannot be changed once an account exists, so they are pinned.
    expect(body.dashboard).toBe("express");
    expect(body.defaults).toEqual({
      responsibilities: {
        fees_collector: "application",
        losses_collector: "application",
      },
    });
    expect(body.configuration).toEqual({
      recipient: {
        capabilities: {
          stripe_balance: { stripe_transfers: { requested: true } },
        },
      },
    });
    expect(body.identity).toEqual({ country: "SE" });
    expect(body.contact_email).toBe("shop@example.test");
  });

  it("requests no merchant configuration, so a seller cannot charge buyers itself", async () => {
    const provider = new StripeConnectAccountProvider();
    const { creates } = withFakeStripe(provider, activeAccount());

    await provider.createAccount(request);

    const configuration = creates[0].body.configuration as Record<
      string,
      unknown
    >;
    expect(configuration.merchant).toBeUndefined();
    expect(configuration.customer).toBeUndefined();
  });

  it("uses a store-derived idempotency key, so a retry cannot open a second account", async () => {
    const provider = new StripeConnectAccountProvider();
    const { creates } = withFakeStripe(provider, activeAccount());

    await provider.createAccount(request);
    await provider.createAccount(request);

    expect(creates[0].options?.idempotencyKey).toBe("connect-account:store-1");
    expect(creates[1].options?.idempotencyKey).toBe(
      creates[0].options?.idempotencyKey,
    );
  });

  it("reads readiness from the transfers capability alone", async () => {
    const provider = new StripeConnectAccountProvider();
    withFakeStripe(provider, activeAccount());

    await expect(provider.createAccount(request)).resolves.toMatchObject({
      accountId: "acct_seller_1",
      transfersActive: true,
    });
  });

  it.each(["pending", "inactive", "restricted", "unrecognised"])(
    "treats a %s transfers capability as not payable",
    async (status) => {
      const provider = new StripeConnectAccountProvider();
      withFakeStripe(provider, activeAccount(status));

      await expect(provider.createAccount(request)).resolves.toMatchObject({
        transfersActive: false,
      });
    },
  );

  it("treats a missing capability block as not payable rather than assuming", async () => {
    const provider = new StripeConnectAccountProvider();
    withFakeStripe(provider, { id: "acct_seller_1" });

    await expect(provider.createAccount(request)).resolves.toMatchObject({
      transfersActive: false,
      requirementsDue: null,
    });
  });

  it("ignores charges_enabled, which says nothing about being payable", async () => {
    const provider = new StripeConnectAccountProvider();
    withFakeStripe(provider, {
      id: "acct_seller_1",
      charges_enabled: true,
      configuration: {
        recipient: {
          capabilities: {
            stripe_balance: { stripe_transfers: { status: "pending" } },
          },
        },
      },
    });

    await expect(provider.createAccount(request)).resolves.toMatchObject({
      transfersActive: false,
    });
  });

  it("refuses a country Connect cannot reach, before calling Stripe", async () => {
    const provider = new StripeConnectAccountProvider();
    const { creates } = withFakeStripe(provider, activeAccount());

    await expect(
      provider.createAccount({ ...request, country: "PK" }),
    ).rejects.toBeInstanceOf(ConnectCountryNotSupportedError);
    expect(creates).toHaveLength(0);
  });

  it("asks only for the onboarding and notification components", async () => {
    const provider = new StripeConnectAccountProvider();
    const { sessions } = withFakeStripe(provider, activeAccount());

    const session = await provider.createOnboardingSession("acct_seller_1");

    expect(sessions[0]).toEqual({
      account: "acct_seller_1",
      components: {
        account_onboarding: { enabled: true },
        notification_banner: { enabled: true },
      },
    });
    expect(session.clientSecret).toBe("accs_secret_1");
  });
});
