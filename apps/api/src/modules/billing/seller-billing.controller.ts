import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { Role, SellerInvoiceStatus } from "@prisma/client";
import { AccessTokenGuard } from "../../common/auth/access-token.guard";
import type { AuthenticatedUser } from "../../common/auth/auth.types";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import { Roles } from "../../common/auth/roles.decorator";
import { RolesGuard } from "../../common/auth/roles.guard";
import { StoreAccessService } from "../delegation/store-access.service";
import { SellerBillingService } from "./seller-billing.service";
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

function parseStatus(value?: string): SellerInvoiceStatus | undefined {
  return value && value in SellerInvoiceStatus
    ? (value as SellerInvoiceStatus)
    : undefined;
}
