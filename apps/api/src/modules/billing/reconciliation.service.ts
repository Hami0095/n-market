import { Injectable, Logger } from "@nestjs/common";
import { SellerInvoiceStatus, SellerPaymentStatus } from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { LedgerService } from "../ledger/ledger.service";

export type StoreReconciliation = {
  storeId: string;
  currency: string;
  /** What the ledger's receivable account says this seller owes. */
  ledgerMinor: bigint;
  /** What the invoices, less confirmed payments, say they owe. */
  invoicedMinor: bigint;
  /** Ledger less invoiced. Zero is the only acceptable answer. */
  differenceMinor: bigint;
  balanced: boolean;
  /** Postings not yet stated on any invoice, which explain a difference. */
  uninvoicedMinor: bigint;
};

export type TrialBalance = {
  currency: string;
  debitsMinor: bigint;
  creditsMinor: bigint;
  balanced: boolean;
};

/**
 * Checking that the two records of the same money agree.
 *
 * Billing keeps a seller's debt twice over: once in the ledger, as the balance
 * of their receivable account, and once in the invoices that state it. Both
 * are derived from the same postings, so they should never disagree — which is
 * exactly why a disagreement is worth looking for. It means a posting was made
 * that no invoice states, or an invoice states one that was never posted, and
 * both are the kind of fault that is cheap to find now and very expensive to
 * find from a seller's complaint in six months.
 *
 * Read-only. Reconciliation reports; it never adjusts. A process that quietly
 * corrected the books to match itself would hide the fault it exists to find.
 */
@Injectable()
export class ReconciliationService {
  private readonly logger = new Logger(ReconciliationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
  ) {}

  /**
   * Compares the ledger and the invoices for one store.
   *
   * A difference is normal mid-week: deliveries since the last run are posted
   * but not yet invoiced. `uninvoicedMinor` is reported alongside so the two
   * can be told apart — a difference that equals the uninvoiced amount is
   * simply a week in progress, and one that does not is a fault.
   */
  async forStore(
    storeId: string,
    currency = "PKR",
  ): Promise<StoreReconciliation> {
    const account = await this.prisma.ledgerAccount.findFirst({
      where: { code: "SELLER_RECEIVABLE", storeId, currency },
      select: { id: true },
    });

    const ledgerMinor = account
      ? (await this.ledger.balance(account.id)).balanceMinor
      : 0n;

    const [charged, settled, uninvoiced] = await Promise.all([
      this.prisma.sellerInvoice.aggregate({
        where: { storeId, currency, status: SellerInvoiceStatus.ISSUED },
        _sum: { subtotalMinor: true },
      }),
      this.prisma.sellerPaymentAllocation.aggregate({
        where: {
          invoice: { storeId, currency, status: SellerInvoiceStatus.ISSUED },
          payment: { status: SellerPaymentStatus.CONFIRMED },
        },
        _sum: { amountMinor: true },
      }),
      this.uninvoicedFor(storeId, currency),
    ]);

    // The ledger balance nets payments off itself, so the comparison is
    // against what is invoiced and unpaid — the same quantity, derived the
    // other way.
    const invoicedMinor =
      (charged._sum.subtotalMinor ?? 0n) - (settled._sum.amountMinor ?? 0n);
    const differenceMinor = ledgerMinor - invoicedMinor;

    return {
      storeId,
      currency,
      ledgerMinor,
      invoicedMinor,
      differenceMinor,
      balanced: differenceMinor === uninvoicedMinorOf(uninvoiced),
      uninvoicedMinor: uninvoicedMinorOf(uninvoiced),
    };
  }

  /**
   * Every store whose two records disagree by more than the week in progress.
   *
   * The report an operator actually wants: not a list of balances, but a list
   * of the ones that are wrong.
   */
  async discrepancies(currency = "PKR"): Promise<StoreReconciliation[]> {
    const accounts = await this.prisma.ledgerAccount.findMany({
      where: { code: "SELLER_RECEIVABLE", currency, storeId: { not: null } },
      select: { storeId: true },
    });

    const results: StoreReconciliation[] = [];
    for (const account of accounts) {
      if (!account.storeId) continue;
      const reconciliation = await this.forStore(account.storeId, currency);
      if (!reconciliation.balanced) results.push(reconciliation);
    }

    if (results.length)
      this.logger.warn(
        `${results.length} store(s) do not reconcile in ${currency}`,
      );

    return results;
  }

  /**
   * Debits and credits across the whole book.
   *
   * The database enforces this per transaction, so a failure here means
   * something got in around the triggers — a disabled trigger during a
   * migration, or a restore from a partial dump. Worth asking anyway: the
   * check is cheap and the failure it catches is catastrophic.
   */
  async trialBalance(currency = "PKR"): Promise<TrialBalance> {
    const totals = await this.ledger.trialBalance(currency);
    return {
      currency,
      debitsMinor: totals.debitsMinor,
      creditsMinor: totals.creditsMinor,
      balanced: totals.debitsMinor === totals.creditsMinor,
    };
  }

  /** Postings against this seller's receivable that no invoice states yet. */
  private async uninvoicedFor(storeId: string, currency: string) {
    return this.prisma.ledgerEntry.findMany({
      where: {
        account: { code: "SELLER_RECEIVABLE", storeId, currency },
        transaction: {
          kind: { in: ["COMMISSION_EARNED", "REVERSAL_COMMISSION_EARNED"] },
          invoiceLines: { none: {} },
        },
      },
      select: { direction: true, amountMinor: true },
    });
  }
}

function uninvoicedMinorOf(
  entries: Array<{ direction: string; amountMinor: bigint }>,
): bigint {
  return entries.reduce(
    (total, entry) =>
      total +
      (entry.direction === "DEBIT" ? entry.amountMinor : -entry.amountMinor),
    0n,
  );
}
