import { Injectable, NotFoundException } from "@nestjs/common";
import {
  Prisma,
  SellerBillingStatus,
  type SellerBillingProfile,
} from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { assertWeekday } from "./billing-period";

/**
 * How a seller is billed.
 *
 * A profile is created on first use with defaults, the way a ledger account
 * is: a seller who has made a sale has to be billable, and refusing to bill
 * them because nobody filled in a form would lose the platform its fee. The
 * defaults are deliberately conservative — no credit limit set, netting off.
 */
@Injectable()
export class SellerBillingService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Finds or creates the profile for a store.
   *
   * Idempotent against a concurrent caller: the unique index on `storeId` is
   * the arbiter, and a lost race re-reads the row the winner wrote.
   */
  async ensureProfile(
    storeId: string,
    client?: Prisma.TransactionClient,
  ): Promise<SellerBillingProfile> {
    const db = client ?? this.prisma;

    const existing = await db.sellerBillingProfile.findUnique({
      where: { storeId },
    });
    if (existing) return existing;

    const store = await db.store.findUnique({
      where: { id: storeId },
      select: { name: true, contactEmail: true },
    });
    if (!store) throw new NotFoundException("Store not found.");

    try {
      return await db.sellerBillingProfile.create({
        data: {
          storeId,
          legalName: store.name,
          billingEmail: store.contactEmail,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const raced = await db.sellerBillingProfile.findUnique({
          where: { storeId },
        });
        if (raced) return raced;
      }
      throw error;
    }
  }

  /**
   * Changes the commercial terms on a profile.
   *
   * There is no route to this. Terms are a commercial agreement, not something
   * a seller sets for themselves: a seller who could raise their own credit
   * limit or lengthen their own grace period would be deciding when the
   * platform gets paid.
   */
  async updateTerms(
    storeId: string,
    terms: {
      legalName?: string;
      taxId?: string | null;
      billingEmail?: string | null;
      billingPhone?: string | null;
      settlementWeekday?: number;
      gracePeriodDays?: number;
      creditLimitMinor?: bigint;
      netSettlementEnabled?: boolean;
      status?: SellerBillingStatus;
    },
  ): Promise<SellerBillingProfile> {
    if (terms.settlementWeekday !== undefined)
      assertWeekday(terms.settlementWeekday);

    if (terms.gracePeriodDays !== undefined && terms.gracePeriodDays < 0)
      throw new Error("A grace period cannot be negative.");

    if (terms.creditLimitMinor !== undefined && terms.creditLimitMinor < 0n)
      throw new Error("A credit limit cannot be negative.");

    const profile = await this.ensureProfile(storeId);
    return this.prisma.sellerBillingProfile.update({
      where: { id: profile.id },
      data: terms,
    });
  }
}
