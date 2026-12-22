/**
 * Currencies Stripe expects without a decimal component.
 *
 * Most currencies are charged in minor units — 1234 means 12.34 — but a
 * handful have no subunit, and sending 1234 for one of those asks for 1,234
 * whole units. Getting this wrong overcharges by a hundredfold.
 */
const ZERO_DECIMAL = new Set([
  "BIF",
  "CLP",
  "DJF",
  "GNF",
  "JPY",
  "KMF",
  "KRW",
  "MGA",
  "PYG",
  "RWF",
  "UGX",
  "VND",
  "VUV",
  "XAF",
  "XOF",
  "XPF",
]);

/**
 * Converts a decimal money string to the integer minor units Stripe wants.
 *
 * Deliberately string arithmetic. `Number("0.29") * 100` is 28.999999999999996,
 * and rounding that is a cent of silent drift on every order — the kind that
 * only surfaces when a settlement fails to reconcile months later.
 */
export function toMinorUnits(amount: string, currency: string): number {
  const trimmed = amount.trim();
  if (!/^-?\d+(\.\d+)?$/.test(trimmed))
    throw new Error(`Not a decimal amount: ${amount}`);

  const negative = trimmed.startsWith("-");
  const [whole, fraction = ""] = trimmed.replace("-", "").split(".");
  const exponent = ZERO_DECIMAL.has(currency.toUpperCase()) ? 0 : 2;

  if (fraction.length > exponent && /[1-9]/.test(fraction.slice(exponent)))
    throw new Error(
      `${amount} has more precision than ${currency} can represent`,
    );

  const padded = fraction.padEnd(exponent, "0").slice(0, exponent);
  const minor = BigInt(whole + padded);
  if (minor > BigInt(Number.MAX_SAFE_INTEGER))
    throw new Error(`Amount too large to charge: ${amount}`);

  return Number(negative ? -minor : minor);
}

/** The inverse, for reading back what a provider says was settled. */
export function fromMinorUnits(minor: number, currency: string): string {
  const exponent = ZERO_DECIMAL.has(currency.toUpperCase()) ? 0 : 2;
  if (exponent === 0) return String(minor);

  const negative = minor < 0;
  const digits = String(Math.abs(minor)).padStart(exponent + 1, "0");
  const whole = digits.slice(0, -exponent);
  const fraction = digits.slice(-exponent);
  return `${negative ? "-" : ""}${whole}.${fraction}`;
}
