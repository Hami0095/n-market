import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { assessCredit, type CreditAssessment } from "./credit-standing";
import { SellerBillingService } from "./seller-billing.service";
import { SellerInvoicesService } from "./seller-invoices.service";

/**
 * Where a seller stands with the platform.
 *
 * Gathers the figures; `credit-standing.ts` decides what they mean. The split
 * is the point: the rule is pure and testable, and this class holds nothing
 * but queries.
 *
 * Nothing acts on the result. Whether an over-limit seller may keep taking
 * orders is a commercial decision that belongs to whoever runs the
 * marketplace, and wiring it into checkout from here would make that decision
 * quietly, in code, on their behalf.
 */
@Injectable()
export class SellerCreditService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly billing: SellerBillingService,
    private readonly invoices: SellerInvoicesService,
  ) {}

  async standingFor(
    storeId: string,
    asOf: Date = new Date(),
  ): Promise<CreditAssessment> {
    const profile = await this.billing.ensureProfile(storeId);

    const [outstandingMinor, overdueMinor] = await Promise.all([
      this.invoices.outstanding(storeId),
      this.invoices.overdue(storeId, asOf),
    ]);

    return assessCredit({
      outstandingMinor,
      overdueMinor,
      creditLimitMinor: profile.creditLimitMinor,
      billingStatus: profile.status,
    });
  }
}
