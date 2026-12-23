import {
  BadRequestException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConnectCountryNotSupportedError } from "../../infrastructure/providers/connect-account.interface";
import type {
  ConnectAccountProvider,
  ConnectAccountState,
  CreateConnectAccountRequest,
} from "../../infrastructure/providers/connect-account.interface";
import { ConnectService } from "./connect.service";

type StoreRow = {
  id: string;
  name: string;
  contactEmail: string | null;
  stripeAccountId: string | null;
  stripeTransfersActive: boolean;
  stripeRequirementsDue: unknown;
};

function store(overrides: Partial<StoreRow> = {}): StoreRow {
  return {
    id: "store-1",
    name: "Khussa House",
    contactEmail: "shop@example.test",
    stripeAccountId: null,
    stripeTransfersActive: false,
    stripeRequirementsDue: null,
    ...overrides,
  };
}

function prismaFor(row: StoreRow | null) {
  const updates: Record<string, unknown>[] = [];
  return {
    updates,
    client: {
      store: {
        findFirst: jest.fn(async () => row),
        findUnique: jest.fn(async () => (row ? { id: row.id } : null)),
        findUniqueOrThrow: jest.fn(async () => row),
        update: jest.fn(async (args: { data: Record<string, unknown> }) => {
          updates.push(args.data);
          return row;
        }),
      },
    },
  };
}

function providerFor(
  state: Partial<ConnectAccountState> & { configured?: boolean } = {},
) {
  const created: CreateConnectAccountRequest[] = [];
  const resolved: ConnectAccountState = {
    accountId: "acct_seller_1",
    transfersActive: false,
    requirementsDue: null,
    ...state,
  };
  const provider: ConnectAccountProvider & {
    created: CreateConnectAccountRequest[];
  } = {
    name: "stripe",
    configured: state.configured ?? true,
    supportedCountries: ["SE"],
    created,
    createAccount: jest.fn(async (request) => {
      created.push(request);
      return resolved;
    }),
    getAccountState: jest.fn(async () => resolved),
    createOnboardingSession: jest.fn(async () => ({
      clientSecret: "accs_secret_1",
      expiresAt: new Date("2026-12-23T12:00:00.000Z"),
    })),
  };
  return provider;
}

function serviceWith(
  row: StoreRow | null,
  provider: ConnectAccountProvider,
): { service: ConnectService; updates: Record<string, unknown>[] } {
  const prisma = prismaFor(row);
  return {
    service: new ConnectService(prisma.client as never, provider),
    updates: prisma.updates,
  };
}

describe("ConnectService", () => {
  describe("createAccount", () => {
    it("registers the seller's store and stores the account id server-side", async () => {
      const provider = providerFor({ transfersActive: false });
      const { service, updates } = serviceWith(store(), provider);

      const status = await service.createAccount("user-1");

      expect(provider.createAccount).toHaveBeenCalledTimes(1);
      // The store is the subject: nothing about the request body decides it.
      expect(
        (provider as never as { created: CreateConnectAccountRequest[] })
          .created[0],
      ).toMatchObject({
        storeId: "store-1",
        country: "SE",
        contactEmail: "shop@example.test",
      });
      expect(updates[0]).toMatchObject({ stripeAccountId: "acct_seller_1" });
      expect(status).toEqual({
        connected: true,
        payable: false,
        requirementsDue: null,
      });
    });

    it("reports a seller as payable only when transfers are active", async () => {
      const provider = providerFor({ transfersActive: true });
      const { service } = serviceWith(store(), provider);

      await expect(service.createAccount("user-1")).resolves.toMatchObject({
        payable: true,
      });
    });

    it("does not create a second account for a store that already has one", async () => {
      const provider = providerFor({ transfersActive: true });
      const { service } = serviceWith(
        store({ stripeAccountId: "acct_existing" }),
        provider,
      );

      await service.createAccount("user-1");

      expect(provider.createAccount).not.toHaveBeenCalled();
      expect(provider.getAccountState).toHaveBeenCalledWith("acct_existing");
    });

    it("refuses a store with no contact email, which a recipient account requires", async () => {
      const provider = providerFor();
      const { service } = serviceWith(store({ contactEmail: null }), provider);

      await expect(service.createAccount("user-1")).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(provider.createAccount).not.toHaveBeenCalled();
    });

    it("refuses a seller in a country Connect cannot reach", async () => {
      const provider = providerFor();
      provider.createAccount = jest.fn(async () => {
        throw new ConnectCountryNotSupportedError("PK is not supported");
      });
      const { service } = serviceWith(store(), provider);

      await expect(service.createAccount("user-1")).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it("refuses when the server has no Stripe credentials", async () => {
      const provider = providerFor({ configured: false });
      const { service } = serviceWith(store(), provider);

      await expect(service.createAccount("user-1")).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    });

    it("does not leak the provider's own error message to the caller or the log", async () => {
      const provider = providerFor();
      provider.createAccount = jest.fn(async () => {
        throw new Error("req_abc123 rejected: sk_test_51UpBG leaked here");
      });
      const { service } = serviceWith(store(), provider);
      const logged: string[] = [];
      jest
        .spyOn(Logger.prototype, "error")
        .mockImplementation((message: unknown) => {
          logged.push(String(message));
        });

      await expect(service.createAccount("user-1")).rejects.toThrow(
        /Try again shortly/,
      );
      await expect(service.createAccount("user-1")).rejects.not.toThrow(
        /sk_test/,
      );
      // A log outlives the request and is read by more people than it was.
      expect(logged.join("\n")).not.toMatch(/sk_test/);
      expect(logged.join("\n")).toContain("[redacted]");

      jest.restoreAllMocks();
    });

    it("refuses a user with no store", async () => {
      const { service } = serviceWith(null, providerFor());

      await expect(service.createAccount("user-1")).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe("createOnboardingSession", () => {
    it("returns only the client secret, never the account id", async () => {
      const provider = providerFor();
      const { service } = serviceWith(
        store({ stripeAccountId: "acct_existing" }),
        provider,
      );

      const session = await service.createOnboardingSession("user-1");

      expect(session).toEqual({
        clientSecret: "accs_secret_1",
        expiresAt: "2026-12-23T12:00:00.000Z",
      });
      expect(JSON.stringify(session)).not.toContain("acct_");
    });

    it("refuses before an account exists", async () => {
      const { service } = serviceWith(store(), providerFor());

      await expect(
        service.createOnboardingSession("user-1"),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe("getStatus", () => {
    it("reports an unconnected store without calling the provider", async () => {
      const provider = providerFor();
      const { service } = serviceWith(store(), provider);

      await expect(service.getStatus("user-1")).resolves.toEqual({
        connected: false,
        payable: false,
        requirementsDue: null,
      });
      expect(provider.getAccountState).not.toHaveBeenCalled();
    });

    it("falls back to the cached capability when the provider is unconfigured", async () => {
      const provider = providerFor({ configured: false });
      const { service } = serviceWith(
        store({
          stripeAccountId: "acct_existing",
          stripeTransfersActive: true,
        }),
        provider,
      );

      await expect(service.getStatus("user-1")).resolves.toMatchObject({
        connected: true,
        payable: true,
      });
      expect(provider.getAccountState).not.toHaveBeenCalled();
    });
  });

  describe("applyAccountState", () => {
    it("writes readiness against the store that owns the account", async () => {
      const { service, updates } = serviceWith(
        store({ stripeAccountId: "acct_existing" }),
        providerFor(),
      );

      await expect(
        service.applyAccountState({
          accountId: "acct_existing",
          transfersActive: true,
          requirementsDue: { entries: [] },
        }),
      ).resolves.toBe(true);

      expect(updates[0]).toMatchObject({ stripeTransfersActive: true });
    });

    it("ignores an event for an account no store claims", async () => {
      const prisma = prismaFor(null);
      const service = new ConnectService(prisma.client as never, providerFor());

      await expect(
        service.applyAccountState({
          accountId: "acct_stranger",
          transfersActive: true,
          requirementsDue: null,
        }),
      ).resolves.toBe(false);
      expect(prisma.client.store.update).not.toHaveBeenCalled();
    });
  });
});
