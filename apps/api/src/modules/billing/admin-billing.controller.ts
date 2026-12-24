import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { Role, SellerPaymentMethod, type SellerPayment } from "@prisma/client";
import { AccessTokenGuard } from "../../common/auth/access-token.guard";
import type { AuthenticatedUser } from "../../common/auth/auth.types";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import { Roles } from "../../common/auth/roles.decorator";
import { RolesGuard } from "../../common/auth/roles.guard";
import { BillingEventsService } from "./billing-events.service";
import { ReconciliationService } from "./reconciliation.service";
import { SellerBillingService } from "./seller-billing.service";
import { SellerInvoicesService } from "./seller-invoices.service";
import { SellerPaymentsService } from "./seller-payments.service";
import { SettlementRunService } from "./settlement-run.service";

/**
 * The write side of billing, for staff only.
 *
 * Everything here changes what a seller owes or states that it has been paid,
 * which is why none of it lives on the seller-facing controller. A seller
 * marking their own payment confirmed is the single most valuable write in
 * this system to forge, and the guard is the only thing standing in front of
 * it.
 *
 * `ADMIN` throughout. Deliberately **not** reachable through `onBehalfOf`
 * delegation: an assisting admin working inside a seller's store should not
 * also be able to forgive that seller's debt, and separating the two is the
 * difference between helping and acting as.
 *
 * Confirmations record who made them. `confirmedBy` is taken from the token,
 * never from the request body — a client that could name its own confirmer
 * could name anybody.
 */
@Controller("admin/billing")
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminBillingController {
  constructor(
    private readonly billing: SellerBillingService,
    private readonly invoices: SellerInvoicesService,
    private readonly payments: SellerPaymentsService,
    private readonly settlement: SettlementRunService,
    private readonly reconciliation: ReconciliationService,
    private readonly events: BillingEventsService,
  ) {}

  /** Sets a seller's commercial terms. */
  @Post("stores/:storeId/terms")
  async setTerms(
    @Param("storeId") storeId: string,
    @Body()
    body: {
      settlementWeekday?: number;
      gracePeriodDays?: number;
      creditLimitMinor?: string;
      netSettlementEnabled?: boolean;
      legalName?: string;
      taxId?: string | null;
      billingEmail?: string | null;
      billingPhone?: string | null;
    },
  ) {
    const profile = await this.billing.updateTerms(storeId, {
      ...body,
      // Parsed from a string, because a bigint does not survive JSON and a
      // credit limit sent as a float is a credit limit that is wrong.
      creditLimitMinor:
        body.creditLimitMinor === undefined
          ? undefined
          : parseMinor(body.creditLimitMinor, "creditLimitMinor"),
    });

    return { storeId: profile.storeId, status: profile.status };
  }

  /** Drafts a store's invoice for a period, without issuing it. */
  @Post("stores/:storeId/invoices/draft")
  async draftInvoice(
    @Param("storeId") storeId: string,
    @Body() body: { periodStart?: string; periodEnd?: string },
  ) {
    const period =
      body.periodStart && body.periodEnd
        ? { start: new Date(body.periodStart), end: new Date(body.periodEnd) }
        : undefined;

    const invoice = await this.invoices.draft({ storeId, period });
    return {
      number: invoice.number,
      status: invoice.status,
      subtotalMinor: invoice.subtotalMinor.toString(),
      totalMinor: invoice.totalMinor.toString(),
      lines: invoice.lines.length,
    };
  }

  /** Issues a drafted invoice. After this its figures are fixed. */
  @Post("invoices/:invoiceId/issue")
  async issueInvoice(@Param("invoiceId") invoiceId: string) {
    const invoice = await this.invoices.issue({ invoiceId });
    return {
      number: invoice.number,
      status: invoice.status,
      issuedAt: invoice.issuedAt?.toISOString() ?? null,
      dueAt: invoice.dueAt?.toISOString() ?? null,
      totalMinor: invoice.totalMinor.toString(),
    };
  }

  @Post("invoices/:invoiceId/void")
  async voidInvoice(
    @Param("invoiceId") invoiceId: string,
    @Body() body: { reason?: string },
  ) {
    const invoice = await this.invoices.void({
      invoiceId,
      reason: body.reason ?? "",
    });
    return { number: invoice.number, status: invoice.status };
  }

  /**
   * Records a payment a seller says they have made.
   *
   * Pending. This posts nothing and reduces nothing — see `confirm`.
   */
  @Post("stores/:storeId/payments")
  async recordPayment(
    @Param("storeId") storeId: string,
    @Body()
    body: {
      reference?: string;
      method?: string;
      amountMinor?: string;
      receivedAt?: string;
      externalReference?: string | null;
      note?: string | null;
      allocations?: Array<{ invoiceId: string; amountMinor: string }>;
    },
  ) {
    const payment = await this.payments.record({
      storeId,
      reference: body.reference ?? "",
      method: parseMethod(body.method),
      amountMinor: parseMinor(body.amountMinor, "amountMinor"),
      receivedAt: body.receivedAt ? new Date(body.receivedAt) : new Date(),
      externalReference: body.externalReference,
      note: body.note,
      allocations: body.allocations?.map((allocation) => ({
        invoiceId: allocation.invoiceId,
        amountMinor: parseMinor(allocation.amountMinor, "allocation amount"),
      })),
    });

    return toPayment(payment);
  }

  /**
   * Confirms that the money arrived. This is the posting.
   *
   * The confirmer is the authenticated admin and nothing else.
   */
  @Post("payments/:paymentId/confirm")
  async confirmPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param("paymentId") paymentId: string,
  ) {
    const payment = await this.payments.confirm({
      paymentId,
      confirmedBy: user.userId,
    });
    return toPayment(payment);
  }

  @Post("payments/:paymentId/reject")
  async rejectPayment(
    @Param("paymentId") paymentId: string,
    @Body() body: { reason?: string },
  ) {
    const payment = await this.payments.reject({
      paymentId,
      reason: body.reason ?? "",
    });
    return toPayment(payment);
  }

  /** Reverses a confirmed payment: a transfer that bounced. */
  @Post("payments/:paymentId/reverse")
  async reversePayment(
    @Param("paymentId") paymentId: string,
    @Body() body: { reason?: string },
  ) {
    await this.payments.reverse({ paymentId, reason: body.reason ?? "" });
    return { reversed: true };
  }

  /** Bills a completed week across every active seller. */
  @Post("settlements/run")
  async runSettlement(
    @Body() body: { periodStart?: string; periodEnd?: string },
  ) {
    const period =
      body.periodStart && body.periodEnd
        ? { start: new Date(body.periodStart), end: new Date(body.periodEnd) }
        : undefined;

    const result = await this.settlement.runWeek({ period });

    return {
      settlementId: result.settlement.id,
      status: result.settlement.status,
      periodStart: result.settlement.periodStart.toISOString(),
      periodEnd: result.settlement.periodEnd.toISOString(),
      storeCount: result.settlement.storeCount,
      invoiceCount: result.settlement.invoiceCount,
      billedMinor: result.settlement.billedMinor.toString(),
      // Returned rather than only logged: whoever ran it needs to know which
      // sellers were missed while they are still looking at the result.
      failures: result.failures,
    };
  }

  @Get("settlements")
  async listSettlements() {
    const runs = await this.settlement.list();
    return runs.map((run) => ({
      id: run.id,
      status: run.status,
      periodStart: run.periodStart.toISOString(),
      periodEnd: run.periodEnd.toISOString(),
      storeCount: run.storeCount,
      invoiceCount: run.invoiceCount,
      billedMinor: run.billedMinor.toString(),
      failureReason: run.failureReason,
    }));
  }

  /** The stores whose ledger and invoices disagree. */
  @Get("reconciliation")
  async reconcile(@Query("currency") currency?: string) {
    const code = (currency ?? "PKR").toUpperCase();
    const [trial, discrepancies] = await Promise.all([
      this.reconciliation.trialBalance(code),
      this.reconciliation.discrepancies(code),
    ]);

    return {
      trialBalance: {
        currency: trial.currency,
        debitsMinor: trial.debitsMinor.toString(),
        creditsMinor: trial.creditsMinor.toString(),
        balanced: trial.balanced,
      },
      discrepancies: discrepancies.map((row) => ({
        storeId: row.storeId,
        ledgerMinor: row.ledgerMinor.toString(),
        invoicedMinor: row.invoicedMinor.toString(),
        uninvoicedMinor: row.uninvoicedMinor.toString(),
        differenceMinor: row.differenceMinor.toString(),
      })),
    };
  }

  /** A store's billing history, as recorded when it happened. */
  @Get("stores/:storeId/events")
  async history(@Param("storeId") storeId: string) {
    const events = await this.events.history(storeId);
    return events.map((event) => ({
      kind: event.kind,
      occurredAt: event.occurredAt.toISOString(),
      notifiedAt: event.notifiedAt?.toISOString() ?? null,
      payload: event.payload,
    }));
  }
}

function toPayment(payment: SellerPayment) {
  return {
    id: payment.id,
    reference: payment.reference,
    status: payment.status,
    method: payment.method,
    currency: payment.currency,
    amountMinor: payment.amountMinor.toString(),
    receivedAt: payment.receivedAt.toISOString(),
    confirmedAt: payment.confirmedAt?.toISOString() ?? null,
    rejectedAt: payment.rejectedAt?.toISOString() ?? null,
  };
}

/**
 * Parses minor units from a string.
 *
 * Refuses anything that is not a plain integer. A money figure arriving as
 * `"1e3"`, `"12.50"` or `"  12 "` is a client that does not understand what
 * this field is, and guessing what it meant is how a seller gets billed the
 * wrong amount.
 */
function parseMinor(value: string | undefined, field: string): bigint {
  if (value === undefined || !/^-?\d+$/.test(value.trim()))
    throw new BadRequestException(
      `${field} has to be a whole number of minor units, sent as a string.`,
    );
  return BigInt(value.trim());
}

function parseMethod(value: string | undefined): SellerPaymentMethod {
  if (!value || !(value in SellerPaymentMethod))
    throw new BadRequestException(
      `method has to be one of ${Object.keys(SellerPaymentMethod).join(", ")}.`,
    );
  return value as SellerPaymentMethod;
}
