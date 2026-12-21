import type { Money } from "@marketplace/types";

/**
 * Formats money for display.
 *
 * Amounts arrive from the API as decimal strings so no precision is lost in
 * transit. Never do arithmetic on the formatted output, and never compute a
 * price on the client that the server will rely on.
 */
export function formatMoney(
  money: Money,
  options: { showDecimals?: boolean } = {},
): string {
  const amount = Number(money.amount);
  if (!Number.isFinite(amount)) return "—";

  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: money.currency,
    currencyDisplay: "code",
    minimumFractionDigits: options.showDecimals ? 2 : 0,
    maximumFractionDigits: options.showDecimals ? 2 : 0,
  })
    .format(amount)
    .replace("PKR", "PKR ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Compact form for dense tables and badges, e.g. "PKR 12.5k". */
export function formatMoneyCompact(money: Money): string {
  const amount = Number(money.amount);
  if (!Number.isFinite(amount)) return "—";
  if (amount < 1000) return `PKR ${amount}`;
  if (amount < 100_000)
    return `PKR ${(amount / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return `PKR ${(amount / 100_000).toFixed(1).replace(/\.0$/, "")} lac`;
}

/** Builds a Money value in PKR from a whole-rupee number. */
export function pkr(amount: number): Money {
  return { amount: String(amount), currency: "PKR" };
}

/** Discount percentage, rounded down. Returns null when there is no discount. */
export function discountPercent(
  price: Money,
  compareAt: Money | null,
): number | null {
  if (!compareAt) return null;
  const now = Number(price.amount);
  const was = Number(compareAt.amount);
  if (!Number.isFinite(now) || !Number.isFinite(was) || was <= now) return null;
  return Math.floor(((was - now) / was) * 100);
}

/**
 * Formats a Pakistani mobile number as `03XX XXXXXXX`, or an international
 * one as `+92 3XX XXXXXXX`. Unrecognised input is returned unchanged rather
 * than mangled.
 */
export function formatPhone(raw: string): string {
  const digits = raw
    .replace(/[^\d+]/g, "")
    // 00 is the international prefix dialled from a Pakistani landline.
    .replace(/^00/, "+");

  const local = digits.startsWith("+92")
    ? `0${digits.slice(3)}`
    : digits.startsWith("92") && digits.length === 12
      ? `0${digits.slice(2)}`
      : digits;

  if (/^03\d{9}$/.test(local)) {
    return `${local.slice(0, 4)} ${local.slice(4)}`;
  }
  return raw;
}

const dateFormatter = new Intl.DateTimeFormat("en-PK", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Karachi",
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-PK", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Karachi",
});

/**
 * Renders an API timestamp. Timestamps are persisted and transmitted in UTC;
 * they are converted to Pakistan Standard Time only for display.
 */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : dateFormatter.format(date);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : dateTimeFormatter.format(date);
}

/** Relative time for activity feeds, e.g. "3 days ago". */
export function formatRelative(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";

  const seconds = Math.round((date.getTime() - now.getTime()) / 1000);
  const formatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  const divisions: Array<[number, Intl.RelativeTimeFormatUnit]> = [
    [60, "second"],
    [60, "minute"],
    [24, "hour"],
    [7, "day"],
    [4.34524, "week"],
    [12, "month"],
    [Number.POSITIVE_INFINITY, "year"],
  ];

  let value = seconds;
  for (const [amount, unit] of divisions) {
    if (Math.abs(value) < amount)
      return formatter.format(Math.round(value), unit);
    value /= amount;
  }
  return formatter.format(Math.round(value), "year");
}

/** Pluralises a count, e.g. `3 products`, `1 product`. */
export function pluralize(
  count: number,
  singular: string,
  plural?: string,
): string {
  return `${count} ${count === 1 ? singular : (plural ?? `${singular}s`)}`;
}
