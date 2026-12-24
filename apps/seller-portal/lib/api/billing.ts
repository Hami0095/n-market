import { api } from "./client";

/**
 * Seller billing: statements, what is owed, and what has been paid.
 *
 * Served by `GET /seller/billing/*` in apps/api, scoped server-side to the
 * authenticated seller's own store.
 *
 * **There is deliberately no mock fallback in this module.** Every other
 * domain here falls back to sample data when the API is unreachable, which is
 * fine for a product list and wrong for money: a seller shown a plausible
 * PKR 0 would conclude they owe nothing. If the API is down, these calls
 * throw and the screen says it cannot reach the API.
 *
 * Every amount crosses the wire as a string of minor units (paisa). It is
 * never parsed into a `number` — see `formatMinor`.
 */

/** How a seller's account stands. Mirrors `CreditStanding` in the API. */
export type CreditStanding = "GOOD" | "OVERDUE" | "OVER_LIMIT" | "SUSPENDED";

export type InvoiceStatus = "DRAFT" | "ISSUED" | "PAID" | "VOID";

export type PaymentStatus = "PENDING" | "CONFIRMED" | "REJECTED" | "REVERSED";

export type PaymentMethod =
  "CASH" | "BANK_TRANSFER" | "MOBILE_WALLET" | "WRITE_OFF";

export interface BillingProfile {
  legalName: string | null;
  taxId: string | null;
  billingEmail: string | null;
  billingPhone: string | null;
  currency: string;
  settlementWeekday: number;
  gracePeriodDays: number;
  creditLimitMinor: string;
  netSettlementEnabled: boolean;
  status: string;
}

export interface Standing {
  standing: CreditStanding;
  outstandingMinor: string;
  overdueMinor: string;
  creditLimitMinor: string;
  headroomMinor: string | null;
  explanation: string;
}

export interface InvoiceLine {
  description: string;
  amountMinor: string;
  sellerOrderId: string | null;
}

export interface Invoice {
  number: string;
  status: InvoiceStatus;
  currency: string;
  periodStart: string;
  periodEnd: string;
  issuedAt: string | null;
  dueAt: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  subtotalMinor: string;
  carriedForwardMinor: string;
  totalMinor: string;
  lines: InvoiceLine[];
}

export interface Payment {
  reference: string;
  method: PaymentMethod;
  status: PaymentStatus;
  currency: string;
  amountMinor: string;
  receivedAt: string;
  confirmedAt: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  externalReference: string | null;
  allocations: Array<{ invoiceId: string; amountMinor: string }>;
}

export interface Payout {
  reference: string;
  status: string;
  currency: string;
  amountMinor: string;
  rail: string;
  instructedAt: string | null;
  confirmedAt: string | null;
  failureReason: string | null;
}

export function getProfile(): Promise<BillingProfile> {
  return api.request<BillingProfile>("/seller/billing/profile");
}

export function getStanding(): Promise<Standing> {
  return api.request<Standing>("/seller/billing/standing");
}

export function listInvoices(): Promise<Invoice[]> {
  return api.request<Invoice[]>("/seller/billing/invoices");
}

export function getInvoice(number: string): Promise<Invoice | null> {
  return api.request<Invoice | null>(
    `/seller/billing/invoices/${encodeURIComponent(number)}`,
  );
}

export function listPayments(): Promise<Payment[]> {
  return api.request<Payment[]>("/seller/billing/payments");
}

export function listPayouts(): Promise<Payout[]> {
  return api.request<Payout[]>("/seller/billing/payouts");
}

/**
 * Renders minor units as money, by integer arithmetic.
 *
 * `BigInt` throughout: `Number("12345678901234567")` has already lost its last
 * digits, and a figure that was exact in the ledger must not stop being exact
 * because a browser displayed it. Only the grouping of the rupee part uses
 * string work, never the value.
 */
export function formatMinor(minor: string, currency = "PKR"): string {
  let value: bigint;
  try {
    value = BigInt(minor);
  } catch {
    return "—";
  }

  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const rupees = absolute / 100n;
  const paisa = absolute % 100n;

  const grouped = rupees.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  return `${negative ? "−" : ""}${currency} ${grouped}.${paisa
    .toString()
    .padStart(2, "0")}`;
}

/** True when a minor-unit string is anything other than zero. */
export function isNonZero(minor: string): boolean {
  try {
    return BigInt(minor) !== 0n;
  } catch {
    return false;
  }
}

/** True when a minor-unit string is above zero. */
export function isPositive(minor: string): boolean {
  try {
    return BigInt(minor) > 0n;
  } catch {
    return false;
  }
}
