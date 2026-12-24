import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import {
  LedgerDirection,
  SellerPayoutStatus,
  type SellerPayout,
} from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { fromMinorUnits } from "../../infrastructure/providers/minor-units";
import type {
  CountryCode,
  CurrencyCode,
} from "../../infrastructure/providers/payment-provider.interface";
import type { PayoutProvider } from "../../infrastructure/providers/payout-provider.interface";
import {
  MarketNotServedError,
  ProviderMarketRouter,
} from "../../infrastructure/providers/provider-market-router";
import { LedgerService } from "../ledger/ledger.service";
import { BILLING_EVENT, BillingEventsService } from "./billing-events.service";
import { SellerBillingService } from "./seller-billing.service";

export class PayoutError extends Error {}

const TRANSACTION_LIMITS = { timeout: 20_000, maxWait: 10_000 };

/**
 * Money going out to a seller.
 *
 * Three states, and the gap between the second and the third is the whole
 * point:
 *
 * 1. `instruct` — the provider accepts the instruction. The amount moves out
 *    of `SELLER_PAYABLE` and into `SELLER_SETTLEMENT_CLEARING`. The seller is
 *    **not** paid, and the books say so: the money is still a liability, just
 *    one that is in flight.
 * 2. `reconcile` — the provider is asked what actually happened. Only a `PAID`
 *    answer from the provider clears the amount out of clearing and into cash.
 * 3. `fail` — the provider says it did not happen. The clearing posting is
 *    reversed, which puts the amount back where it was: owed.
 *
 * Nothing in this class marks a payout paid on its own authority, and the
 * table will not accept a `PAID` row without a provider reference and a
 * confirmation behind it. A seller marked paid on an accepted instruction is a
 * seller chasing money that never left, and the ledger would already have said
 * it was gone.
 *
 * **Nothing calls `instruct` today.** Under cash on delivery the courier hands
 * the buyer's money to the seller, so the platform never holds it and owes
 * sellers nothing. This exists so that the day the platform does collect, the
 * paying-out side is already correct rather than written in a hurry.
 */
@Injectable()
export class SellerPayoutsService {
  private readonly logger = new Logger(SellerPayoutsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly billing: SellerBillingService,
    private readonly events: BillingEventsService,
    private readonly router: ProviderMarketRouter,
  ) {}

  /**
   * Whether this platform can pay a seller in a given country and currency at
   * all.
   *
   * Asked before a payout is created rather than discovered when one fails.
   * The provider declares its reach; a destination it does not list is not a
   * destination, and telling a seller otherwise is a promise the platform
   * cannot keep.
   */
  routeFor(
    country: string,
    currency: string,
  ): { provider: PayoutProvider; rail: string } | null {
    try {
      const route = this.router.payoutRouteFor({
        sellerCountry: country as CountryCode,
        currency: currency.toUpperCase() as CurrencyCode,
      });
      return { provider: route.provider, rail: route.destination.rail };
    } catch (error) {
      // A market nobody serves is an answer, not a crash. Every other failure
      // is a real one and is left to propagate.
      if (error instanceof MarketNotServedError) return null;
      throw error;
    }
  }

  /**
   * Creates a payout, pending. Nothing has been sent and nothing posted.
   *
   * Refused outright when the provider cannot reach the destination, so a row
   * that could never be paid is never created.
   */
  async create(input: {
    storeId: string;
    reference: string;
    amountMinor: bigint;
    country: string;
  }): Promise<SellerPayout> {
    if (input.amountMinor <= 0n)
      throw new BadRequestException("A payout has to be a positive amount.");

    const profile = await this.billing.ensureProfile(input.storeId);

    // Asked before the row exists rather than discovered when the payout
    // fails. Pakistan is the live case: no approved provider reaches it, so
    // this refuses rather than creating a payout nobody can ever pay.
    const route = this.routeFor(input.country, profile.currency);
    if (!route)
      throw new ServiceUnavailableException(
        `No approved provider can pay a seller in ${input.country} in ${profile.currency}.`,
      );

    return this.prisma.sellerPayout.create({
      data: {
        profileId: profile.id,
        storeId: input.storeId,
        reference: input.reference.trim(),
        currency: profile.currency,
        amountMinor: input.amountMinor,
        providerName: route.provider.name,
        rail: route.rail,
      },
    });
  }

  /**
   * Sends the instruction, and moves the amount into clearing.
   *
   * The posting happens only once the provider has accepted. An instruction
   * that was never accepted has moved nothing, and posting first would leave
   * the books showing money in flight that no provider has heard of.
   */
  async instruct(input: {
    payoutId: string;
    providerRecipientId: string;
    country: string;
    actorId?: string;
  }): Promise<SellerPayout> {
    const payout = await this.prisma.sellerPayout.findUniqueOrThrow({
      where: { id: input.payoutId },
    });

    const route = this.routeFor(input.country, payout.currency);
    if (!route)
      throw new ServiceUnavailableException(
        `No approved provider can pay a seller in ${input.country} in ${payout.currency}.`,
      );
    const provider = route.provider;

    if (payout.status === SellerPayoutStatus.INSTRUCTED) return payout;
    if (payout.status !== SellerPayoutStatus.PENDING)
      throw new BadRequestException(
        `Payout ${payout.reference} is ${payout.status.toLowerCase()} and cannot be instructed again.`,
      );

    const payable = await this.ledger.ensureAccount({
      code: "SELLER_PAYABLE",
      currency: payout.currency,
      storeId: payout.storeId,
    });
    const clearing = await this.ledger.ensureAccount({
      code: "SELLER_SETTLEMENT_CLEARING",
      currency: payout.currency,
      storeId: payout.storeId,
    });

    const result = await provider.sendPayout({
      settlementId: payout.id,
      providerRecipientId: input.providerRecipientId,
      // The boundary speaks in decimal strings, the ledger in minor units.
      // Converted at the edge and nowhere else, so no float ever touches a
      // figure on its way to a provider.
      money: {
        amount: fromMinorUnits(Number(payout.amountMinor), payout.currency),
        currency: payout.currency as CurrencyCode,
      },
    });

    // A provider that answers FAILED immediately has not taken the
    // instruction, so nothing is posted and the payout is marked failed.
    if (result.status === "FAILED")
      return this.fail({
        payoutId: payout.id,
        reason: `${provider.name} refused the instruction`,
      });

    const instructedAt = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const posting = await this.ledger.post(
        {
          idempotencyKey: `payout:instructed:${payout.id}`,
          kind: "PAYOUT_INSTRUCTED",
          currency: payout.currency,
          occurredAt: instructedAt,
          description: `Payout instructed to seller (${payout.reference})`,
          lines: [
            // Out of what the platform owes, into what it has told somebody to
            // send. Still a liability either way: the seller has not been paid.
            {
              accountId: payable.id,
              direction: LedgerDirection.DEBIT,
              amountMinor: payout.amountMinor,
            },
            {
              accountId: clearing.id,
              direction: LedgerDirection.CREDIT,
              amountMinor: payout.amountMinor,
            },
          ],
          metadata: {
            sellerPayoutId: payout.id,
            providerReference: result.providerReference,
          },
        },
        tx,
      );

      return tx.sellerPayout.update({
        where: { id: payout.id },
        data: {
          status: SellerPayoutStatus.INSTRUCTED,
          providerName: provider.name,
          instructedAt,
          providerRecipientId: input.providerRecipientId,
          providerReference: result.providerReference,
          clearingTransactionId: posting.id,
        },
      });
    }, TRANSACTION_LIMITS);

    await this.events.record({
      kind: BILLING_EVENT.PAYOUT_INSTRUCTED,
      storeId: payout.storeId,
      actorId: input.actorId,
      payload: {
        reference: payout.reference,
        amountMinor: payout.amountMinor,
        provider: provider.name,
      },
    });

    return updated;
  }

  /**
   * Asks the provider what actually happened, and records only that.
   *
   * The provider is the single authority. This method does not decide a payout
   * succeeded, it reports what it was told, which is why there is no `markPaid`
   * anywhere in this service for anybody to call by mistake.
   */
  async reconcile(payoutId: string, country: string): Promise<SellerPayout> {
    const payout = await this.prisma.sellerPayout.findUniqueOrThrow({
      where: { id: payoutId },
    });

    const route = this.routeFor(country, payout.currency);
    if (!route)
      throw new ServiceUnavailableException(
        `No approved provider can confirm a payout into ${country}.`,
      );
    const provider = route.provider;

    if (payout.status === SellerPayoutStatus.PAID) return payout;
    if (!payout.providerReference)
      throw new BadRequestException(
        `Payout ${payout.reference} was never instructed, so there is nothing to reconcile.`,
      );

    const result = await provider.verifyPayoutStatus(payout.providerReference);

    if (result.status === "PENDING") {
      this.logger.log(
        `Payout ${payout.reference} is still pending at ${provider.name}`,
      );
      return payout;
    }

    if (result.status === "FAILED")
      return this.fail({
        payoutId: payout.id,
        reason: `${provider.name} reported the payout as failed`,
      });

    return this.recordPaid(payout, result.providerReference);
  }

  /**
   * Clears a confirmed payout out of clearing and into cash.
   *
   * Private, and reachable only from `reconcile`, so the only path to a PAID
   * payout runs through an answer from the provider.
   */
  private async recordPaid(
    payout: SellerPayout,
    providerReference: string,
  ): Promise<SellerPayout> {
    const clearing = await this.ledger.ensureAccount({
      code: "SELLER_SETTLEMENT_CLEARING",
      currency: payout.currency,
      storeId: payout.storeId,
    });
    const cash = await this.ledger.ensureAccount({
      code: "PLATFORM_CASH",
      currency: payout.currency,
    });

    const confirmedAt = new Date();

    const paid = await this.prisma.$transaction(async (tx) => {
      const posting = await this.ledger.post(
        {
          idempotencyKey: `payout:paid:${payout.id}`,
          kind: "PAYOUT_PAID",
          currency: payout.currency,
          occurredAt: confirmedAt,
          description: `Payout confirmed paid to seller (${payout.reference})`,
          lines: [
            // The liability finally goes, and the platform's cash with it.
            {
              accountId: clearing.id,
              direction: LedgerDirection.DEBIT,
              amountMinor: payout.amountMinor,
            },
            {
              accountId: cash.id,
              direction: LedgerDirection.CREDIT,
              amountMinor: payout.amountMinor,
            },
          ],
          metadata: { sellerPayoutId: payout.id, providerReference },
        },
        tx,
      );

      return tx.sellerPayout.update({
        where: { id: payout.id },
        data: {
          status: SellerPayoutStatus.PAID,
          confirmedAt,
          providerReference,
          paidTransactionId: posting.id,
        },
      });
    }, TRANSACTION_LIMITS);

    await this.events.record({
      kind: BILLING_EVENT.PAYOUT_PAID,
      storeId: payout.storeId,
      payload: {
        reference: payout.reference,
        amountMinor: payout.amountMinor,
        providerReference,
      },
    });

    return paid;
  }

  /**
   * Records a payout that did not happen.
   *
   * If it had been instructed, the clearing posting is reversed, which puts the
   * amount back to being owed. The original posting stays: the platform did
   * instruct the payment, and the books should say so.
   */
  async fail(input: {
    payoutId: string;
    reason: string;
  }): Promise<SellerPayout> {
    if (!input.reason.trim())
      throw new BadRequestException("Say why the payout failed.");

    const payout = await this.prisma.sellerPayout.findUniqueOrThrow({
      where: { id: input.payoutId },
    });

    if (payout.status === SellerPayoutStatus.PAID)
      throw new BadRequestException(
        `Payout ${payout.reference} is confirmed paid. Reverse it rather than marking it failed.`,
      );

    if (payout.clearingTransactionId)
      await this.ledger.reverse({
        transactionId: payout.clearingTransactionId,
        idempotencyKey: `payout:instructed:reversed:${payout.id}`,
        occurredAt: new Date(),
        reason: `payout to seller (${payout.reference}) — ${input.reason.trim()}`,
      });

    const failed = await this.prisma.sellerPayout.update({
      where: { id: payout.id },
      data: {
        status: SellerPayoutStatus.FAILED,
        failedAt: new Date(),
        failureReason: input.reason.trim(),
      },
    });

    await this.events.record({
      kind: BILLING_EVENT.PAYOUT_FAILED,
      storeId: payout.storeId,
      payload: {
        reference: payout.reference,
        amountMinor: payout.amountMinor,
        reason: input.reason.trim(),
      },
    });

    this.logger.warn(
      `Payout ${payout.reference} failed: ${input.reason.trim()}`,
    );
    return failed;
  }

  async list(storeId: string): Promise<SellerPayout[]> {
    return this.prisma.sellerPayout.findMany({
      where: { storeId },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }
}
