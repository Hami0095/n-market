import { fromMinorUnits, toMinorUnits } from "./minor-units";

/**
 * Converting money to and from minor units.
 *
 * The behaviour worth protecting: no float ever touches an amount, a
 * zero-decimal currency is not multiplied by a hundred, and precision that
 * cannot survive the conversion is refused rather than rounded away.
 */

describe("toMinorUnits", () => {
  it("converts ordinary two-decimal amounts", () => {
    expect(toMinorUnits("12.34", "EUR")).toBe(1234);
    expect(toMinorUnits("0.29", "EUR")).toBe(29);
    expect(toMinorUnits("1000", "PKR")).toBe(100000);
    expect(toMinorUnits("0.05", "INR")).toBe(5);
  });

  it("does not drift where a float would", () => {
    // Number("0.29") * 100 is 28.999999999999996.
    for (const [amount, expected] of [
      ["0.29", 29],
      ["8.21", 821],
      ["335.84", 33584],
      ["1.15", 115],
    ] as const)
      expect(toMinorUnits(amount, "EUR")).toBe(expected);
  });

  it("leaves zero-decimal currencies alone", () => {
    // 1234 JPY is 1234, not 123400.
    expect(toMinorUnits("1234", "JPY")).toBe(1234);
    expect(toMinorUnits("1234", "jpy")).toBe(1234);
  });

  it("pads a short fraction", () => {
    expect(toMinorUnits("5.1", "EUR")).toBe(510);
  });

  it("refuses precision the currency cannot represent", () => {
    expect(() => toMinorUnits("1.005", "EUR")).toThrow(/more precision/);
    expect(() => toMinorUnits("10.5", "JPY")).toThrow(/more precision/);
  });

  it("accepts trailing zeroes that lose nothing", () => {
    expect(toMinorUnits("1.2300", "EUR")).toBe(123);
    expect(toMinorUnits("1234.00", "JPY")).toBe(1234);
  });

  it("refuses anything that is not a decimal amount", () => {
    for (const bad of ["", "abc", "1,234.00", "1e3", "12.34.56", "$5", "5."])
      expect(() => toMinorUnits(bad, "EUR")).toThrow(/Not a decimal amount/);
  });

  it("handles negative amounts, for reversals", () => {
    expect(toMinorUnits("-12.34", "EUR")).toBe(-1234);
  });
});

describe("fromMinorUnits", () => {
  it("round-trips an amount", () => {
    for (const amount of ["12.34", "0.29", "1000.00", "0.05"])
      expect(fromMinorUnits(toMinorUnits(amount, "EUR"), "EUR")).toBe(
        Number(amount).toFixed(2),
      );
  });

  it("keeps zero-decimal currencies whole", () => {
    expect(fromMinorUnits(1234, "JPY")).toBe("1234");
  });

  it("pads amounts below one unit", () => {
    expect(fromMinorUnits(5, "EUR")).toBe("0.05");
    expect(fromMinorUnits(0, "EUR")).toBe("0.00");
  });
});
