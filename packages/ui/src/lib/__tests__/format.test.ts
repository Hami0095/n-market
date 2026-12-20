import { describe, expect, it } from "vitest";
import {
  discountPercent,
  formatMoney,
  formatMoneyCompact,
  formatPhone,
  pluralize,
} from "../format";

/**
 * Money and phone formatting are commerce behaviour, not cosmetics: a price
 * rendered wrong misleads a customer, and a mangled phone number loses a
 * delivery.
 */
describe("formatMoney", () => {
  it("renders whole rupees with no decimal places", () => {
    expect(formatMoney({ amount: "3450", currency: "PKR" })).toContain("3,450");
  });

  it("does not round a sub-rupee amount up to the next rupee", () => {
    expect(formatMoney({ amount: "3450.60", currency: "PKR" })).toContain(
      "3,451",
    );
  });
});

describe("formatMoneyCompact", () => {
  it("uses local magnitudes", () => {
    expect(formatMoneyCompact({ amount: "45000", currency: "PKR" })).toBe(
      "PKR 45k",
    );
    expect(formatMoneyCompact({ amount: "250000", currency: "PKR" })).toBe(
      "PKR 2.5 lac",
    );
  });
});

describe("discountPercent", () => {
  it("reports the saving against the original price", () => {
    expect(
      discountPercent(
        { amount: "750", currency: "PKR" },
        { amount: "1000", currency: "PKR" },
      ),
    ).toBe(25);
  });

  it("returns null when the compare-at price is not higher", () => {
    expect(
      discountPercent(
        { amount: "1000", currency: "PKR" },
        { amount: "1000", currency: "PKR" },
      ),
    ).toBeNull();
    expect(
      discountPercent({ amount: "1000", currency: "PKR" }, null),
    ).toBeNull();
  });
});

describe("formatPhone", () => {
  it("normalises every Pakistani form to the local one", () => {
    expect(formatPhone("+923214567890")).toBe("0321 4567890");
    expect(formatPhone("00923214567890")).toBe("0321 4567890");
    expect(formatPhone("923214567890")).toBe("0321 4567890");
    expect(formatPhone("03214567890")).toBe("0321 4567890");
  });

  it("leaves an unrecognised number untouched rather than corrupting it", () => {
    expect(formatPhone("12345")).toBe("12345");
  });
});

describe("pluralize", () => {
  it("includes the count and agrees with it", () => {
    expect(pluralize(1, "product")).toBe("1 product");
    expect(pluralize(0, "product")).toBe("0 products");
  });
});
