import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { Role, SellerInvoiceStatus } from "@prisma/client";
import { AccessTokenGuard } from "../../common/auth/access-token.guard";
import type { AuthenticatedUser } from "../../common/auth/auth.types";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import { Roles } from "../../common/auth/roles.decorator";
import { RolesGuard } from "../../common/auth/roles.guard";
import { StoreAccessService } from "../delegation/store-access.service";
import type { CreditAssessment } from "./credit-standing";
import { SellerBillingService } from "./seller-billing.service";
import { SellerCreditService } from "./seller-credit.service";
import { BillingConsentService } from "./billing-consent.service";
import { BillingEventsService } from "./billing-events.service";
import type { PaymentWithAllocations } from "./seller-payments.service";
import { SellerPaymentsService } from "./seller-payments.service";
import { SellerPayoutsService } from "./seller-payouts.service";
import {
  SellerInvoicesService,
  type InvoiceWithLines,
} from "./seller-invoices.service";

/**
 * What a seller can see about their own billing.
 *
 * **Read-only, and deliberately.** A seller cannot draft, issue or void an
 * invoice, cannot change their own terms, and cannot mark anything paid. An
 * invoice is produced from the ledger by a settlement run, and a payment is
 * recognised when the money arrives — neither is something a request should be
 * able to assert.
 *
 * `onBehalfOf` is not accepted, for the same reason it is refused on orders:
 * these are a seller's financial records, and an assisting admin reaching them
 * needs its own delegated permission and audit trail.
 */
@Controller("seller/billing")
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(Role.SELLER)
export class SellerBillingController {
  constructor(
    private readonly billing: SellerBillingService,
    private readonly invoices: SellerInvoicesService,
    private readonly payments: SellerPaymentsService,
    private readonly credit: SellerCreditService,
    private readonly payouts: SellerPayoutsService,
    private readonly consent: BillingConsentService,
    private readonly events: BillingEventsService,
    private readonly access: StoreAccessService,
  ) {}

  @Get("profile")
  async profile(@CurrentUser() user: AuthenticatedUser) {
    const { storeId } = await this.access.resolveOwn(user);
    const profile = await this.billing.ensureProfile(storeId);

    return {
      legalName: profile.legalName,
      taxId: profile.taxId,
      billingEmail: profile.billingEmail,
      billingPhone: profile.billingPhone,
      currency: profile.currency,
      settlementWeekday: profile.settlementWeekday,
      gracePeriodDays: profile.gracePeriodDays,
      creditLimitMinor: profile.creditLimitMinor.toString(),
      netSettlementEnabled: profile.netSettlementEnabled,
      status: profile.status,
    };
  }

  @Get("invoices")
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query("status") status?: string,
  ) {
    const { storeId } = await this.access.resolveOwn(user);
    const invoices = await this.invoices.list(storeId, {
      status: parseStatus(status),
    });
    return invoices.map(toResponse);
  }

  /**
   * Where this seller stands: what they owe, what is late, and what their
   * limit is.
   *
   * Reported, not enforced. Nothing on this platform refuses a seller an order
   * on the strength of this figure yet; see docs/payments/SETTLEMENT_FLOW.md.
   */
  @Get("standing")
  async standing(@CurrentUser() user: AuthenticatedUser) {
    const { storeId } = await this.access.resolveOwn(user);
    return toStanding(await this.credit.standingFor(storeId));
  }

  /**
   * Payments recorded against this account.
   *
   * Including the ones still pending and the ones rejected, because a seller
   * who has sent money needs to see that it is waiting to be checked rather
   * than be shown nothing and send it again.
   */
  @Get("payments")
  async listPayments(@CurrentUser() user: AuthenticatedUser) {
    const { storeId } = await this.access.resolveOwn(user);
    const payments = await this.payments.list(storeId);
    return payments.map(toPayment);
  }

  /**
   * Payouts to this seller.
   *
   * Empty today: under cash on delivery the courier hands the buyer's money
   * straight to the seller, so the platform holds none of it and owes nothing.
   * The endpoint exists so the screen does not have to special-case a feature
   * that is coming.
   */
  @Get("payouts")
  async listPayouts(@CurrentUser() user: AuthenticatedUser) {
    const { storeId } = await this.access.resolveOwn(user);
    const payouts = await this.payouts.list(storeId);

    return payouts.map((payout) => ({
      reference: payout.reference,
      status: payout.status,
      currency: payout.currency,
      amountMinor: payout.amountMinor.toString(),
      rail: payout.rail,
      instructedAt: payout.instructedAt?.toISOString() ?? null,
      // Only ever set on provider confirmation. A seller reading this can
      // trust that "paid" means paid.
      confirmedAt: payout.confirmedAt?.toISOString() ?? null,
      failureReason: payout.failureReason,
    }));
  }

  /** What this seller has agreed to, and which version of it. */
  @Get("consents")
  async listConsents(@CurrentUser() user: AuthenticatedUser) {
    const { storeId } = await this.access.resolveOwn(user);
    const consents = await this.consent.history(storeId);

    // The IP address and user agent are deliberately not returned. They are
    // held as evidence, not as something to display back.
    return consents.map((row) => ({
      kind: row.kind,
      documentVersion: row.documentVersion,
      acceptedAt: row.acceptedAt.toISOString(),
      withdrawnAt: row.withdrawnAt?.toISOString() ?? null,
    }));
  }

  /**
   * This account's billing history.
   *
   * The same trail staff see, minus who did what: a seller needs to know their
   * statement was issued and their payment confirmed, not which member of
   * staff pressed the button.
   */
  @Get("history")
  async history(@CurrentUser() user: AuthenticatedUser) {
    const { storeId } = await this.access.resolveOwn(user);
    const events = await this.events.history(storeId, 50);

    return events.map((event) => ({
      kind: event.kind,
      occurredAt: event.occurredAt.toISOString(),
      payload: event.payload,
    }));
  }

  @Get("invoices/:number")
  async get(
    @CurrentUser() user: AuthenticatedUser,
    @Param("number") number: string,
  ) {
    const { storeId } = await this.access.resolveOwn(user);
    const invoice = await this.invoices.byNumber(storeId, number);
    if (!invoice) return null;
    return toResponse(invoice);
  }
}

/**
 * An invoice as JSON.
 *
 * Minor units are rendered as strings, not numbers. A bigint does not survive
 * `JSON.stringify`, and sending money as a float is how a figure that was
 * exact in the database stops being exact in a browser.
 */
function toResponse(invoice: InvoiceWithLines) {
  return {
    number: invoice.number,
    status: invoice.status,
    currency: invoice.currency,
    periodStart: invoice.periodStart.toISOString(),
    periodEnd: invoice.periodEnd.toISOString(),
    issuedAt: invoice.issuedAt?.toISOString() ?? null,
    dueAt: invoice.dueAt?.toISOString() ?? null,
    voidedAt: invoice.voidedAt?.toISOString() ?? null,
    voidReason: invoice.voidReason,
    subtotalMinor: invoice.subtotalMinor.toString(),
    carriedForwardMinor: invoice.carriedForwardMinor.toString(),
    totalMinor: invoice.totalMinor.toString(),
    lines: invoice.lines.map((line) => ({
      description: line.description,
      amountMinor: line.amountMinor.toString(),
      sellerOrderId: line.sellerOrderId,
    })),
  };
}

function toStanding(assessment: CreditAssessment) {
  return {
    standing: assessment.standing,
    outstandingMinor: assessment.outstandingMinor.toString(),
    overdueMinor: assessment.overdueMinor.toString(),
    creditLimitMinor: assessment.creditLimitMinor.toString(),
    headroomMinor: assessment.headroomMinor?.toString() ?? null,
    explanation: assessment.explanation,
  };
}

/**
 * A payment as JSON.
 *
 * `confirmedBy` is left out on purpose: which member of staff checked a
 * transfer is internal, and naming them to the seller invites them to be
 * chased directly.
 */
function toPayment(payment: PaymentWithAllocations) {
  return {
    reference: payment.reference,
    method: payment.method,
    status: payment.status,
    currency: payment.currency,
    amountMinor: payment.amountMinor.toString(),
    receivedAt: payment.receivedAt.toISOString(),
    confirmedAt: payment.confirmedAt?.toISOString() ?? null,
    rejectedAt: payment.rejectedAt?.toISOString() ?? null,
    rejectionReason: payment.rejectionReason,
    externalReference: payment.externalReference,
    allocations: payment.allocations.map((allocation) => ({
      invoiceId: allocation.invoiceId,
      amountMinor: allocation.amountMinor.toString(),
    })),
  };
}

function parseStatus(value?: string): SellerInvoiceStatus | undefined {
  return value && value in SellerInvoiceStatus
    ? (value as SellerInvoiceStatus)
    : undefined;
}
