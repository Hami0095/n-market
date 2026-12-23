import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import {
  CONNECT_ACCOUNT_PROVIDER,
  ConnectCountryNotSupportedError,
  type ConnectAccountProvider,
  type ConnectAccountState,
} from "../../infrastructure/providers/connect-account.interface";

/**
 * What a seller is told about their payout account.
 *
 * `payable` is the single honest answer to "will I be paid for a sale": it is
 * the provider's transfers capability and nothing else. A seller who has
 * finished every onboarding screen but whose capability is still inactive is
 * told they are not payable yet, because they are not.
 */
export type ConnectStatus = {
  connected: boolean;
  payable: boolean;
  requirementsDue: unknown;
};

@Injectable()
export class ConnectService {
  private readonly logger = new Logger(ConnectService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(CONNECT_ACCOUNT_PROVIDER)
    private readonly accounts: ConnectAccountProvider,
  ) {}

  /**
   * Creates the seller's connected account, or returns the one they have.
   *
   * Idempotent at both layers: this checks for a stored id first, and the
   * provider is given a key derived from the store, so a race that gets past
   * the check still cannot open a second account for one seller.
   */
  async createAccount(userId: string): Promise<ConnectStatus> {
    const store = await this.findOwnedStore(userId);
    if (store.stripeAccountId)
      return this.refreshStatus(store.id, store.stripeAccountId);

    this.requireConfigured();

    if (!store.contactEmail)
      throw new BadRequestException(
        "Add a contact email to your store before setting up payouts.",
      );

    const country = sellerCountry();
    let state: ConnectAccountState;
    try {
      state = await this.accounts.createAccount({
        storeId: store.id,
        country,
        contactEmail: store.contactEmail,
        displayName: store.name,
      });
    } catch (error) {
      if (error instanceof ConnectCountryNotSupportedError)
        throw new BadRequestException(
          `Payouts are not available for sellers in ${country} yet.`,
        );
      throw this.unavailable(error, "create a payout account");
    }

    await this.persist(store.id, state);
    return toStatus(state);
  }

  /**
   * Mints a client secret for the provider's embedded onboarding UI.
   *
   * Only the secret is returned. The account id stays here: it identifies
   * where a seller's earnings go, and nothing in the browser needs it.
   */
  async createOnboardingSession(userId: string): Promise<{
    clientSecret: string;
    expiresAt: string;
  }> {
    const store = await this.findOwnedStore(userId);
    if (!store.stripeAccountId)
      throw new BadRequestException(
        "Set up a payout account before starting onboarding.",
      );

    this.requireConfigured();

    try {
      const session = await this.accounts.createOnboardingSession(
        store.stripeAccountId,
      );
      return {
        clientSecret: session.clientSecret,
        expiresAt: session.expiresAt.toISOString(),
      };
    } catch (error) {
      throw this.unavailable(error, "start payout onboarding");
    }
  }

  /** Reads the seller's current state, asking the provider rather than cache. */
  async getStatus(userId: string): Promise<ConnectStatus> {
    const store = await this.findOwnedStore(userId);
    if (!store.stripeAccountId)
      return { connected: false, payable: false, requirementsDue: null };
    return this.refreshStatus(store.id, store.stripeAccountId);
  }

  /**
   * Writes readiness for one account, as the provider reported it.
   *
   * Addressed by account id, not by store: a webhook names the account, and
   * looking the store up from it is what keeps an event about one seller from
   * ever being applied to another.
   */
  async applyAccountState(state: ConnectAccountState): Promise<boolean> {
    const store = await this.prisma.store.findUnique({
      where: { stripeAccountId: state.accountId },
      select: { id: true },
    });
    if (!store) return false;
    await this.persist(store.id, state);
    return true;
  }

  private async refreshStatus(
    storeId: string,
    accountId: string,
  ): Promise<ConnectStatus> {
    if (!this.accounts.configured) {
      const store = await this.prisma.store.findUniqueOrThrow({
        where: { id: storeId },
        select: { stripeTransfersActive: true, stripeRequirementsDue: true },
      });
      return {
        connected: true,
        payable: store.stripeTransfersActive,
        requirementsDue: store.stripeRequirementsDue,
      };
    }

    try {
      const state = await this.accounts.getAccountState(accountId);
      await this.persist(storeId, state);
      return toStatus(state);
    } catch (error) {
      throw this.unavailable(error, "read your payout account");
    }
  }

  private async persist(
    storeId: string,
    state: ConnectAccountState,
  ): Promise<void> {
    await this.prisma.store.update({
      where: { id: storeId },
      data: {
        stripeAccountId: state.accountId,
        stripeTransfersActive: state.transfersActive,
        stripeRequirementsDue: toJson(state.requirementsDue),
      },
    });
  }

  private async findOwnedStore(userId: string) {
    const store = await this.prisma.store.findFirst({
      where: { seller: { userId } },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        contactEmail: true,
        stripeAccountId: true,
      },
    });
    if (!store) throw new NotFoundException("Store not found.");
    return store;
  }

  private requireConfigured(): void {
    if (!this.accounts.configured)
      throw new ServiceUnavailableException(
        "Payouts are not configured on this server.",
      );
  }

  /**
   * Turns a provider failure into a 503 without echoing it.
   *
   * The provider's message can carry request ids and echoed parameters, so it
   * is logged here and not handed to the caller.
   */
  private unavailable(
    error: unknown,
    action: string,
  ): ServiceUnavailableException {
    this.logger.error(
      `Stripe Connect could not ${action}: ${redact(
        error instanceof Error ? error.message : "unknown error",
      )}`,
    );
    return new ServiceUnavailableException(
      `Could not ${action} right now. Try again shortly.`,
    );
  }
}

/**
 * Strips anything key-shaped out of text bound for a log.
 *
 * A provider's error message is free text this server did not write, and it
 * can echo the parameters of the failing request. Logs outlive the request
 * and are read by more people than the request was, so the message is
 * redacted here rather than trusted to be clean.
 */
function redact(message: string): string {
  return message.replace(
    /\b(?:sk|rk|pk|whsec|rkcs|accs)_[A-Za-z0-9_]+/g,
    "[redacted]",
  );
}

function toStatus(state: ConnectAccountState): ConnectStatus {
  return {
    connected: true,
    payable: state.transfersActive,
    requirementsDue: state.requirementsDue ?? null,
  };
}

function toJson(value: unknown): Prisma.InputJsonValue | typeof Prisma.DbNull {
  return value === null || value === undefined
    ? Prisma.DbNull
    : (value as Prisma.InputJsonValue);
}

/**
 * Where this platform's sellers are, for account creation.
 *
 * One country, not per-seller: the platform holds one Connect licence, and a
 * seller outside its reach cannot be registered whatever is entered here. The
 * provider refuses an unsupported value rather than this function guessing.
 */
function sellerCountry(): string {
  return (
    process.env.STRIPE_CONNECT_DEFAULT_SELLER_COUNTRY?.trim().toUpperCase() ||
    "SE"
  );
}
