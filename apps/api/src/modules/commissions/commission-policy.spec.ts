import {
  assertValidRate,
  cappedCommission,
  commissionForLines,
  CommissionRateError,
  configuredCommissionPerUnitMinor,
  DEFAULT_COMMISSION_PER_UNIT_MINOR,
} from "./commission-policy";

describe("configuredCommissionPerUnitMinor", () => {
  it("defaults to PKR 1 an item", () => {
    expect(configuredCommissionPerUnitMinor({})).toBe(100);
    expect(DEFAULT_COMMISSION_PER_UNIT_MINOR).toBe(100);
  });

  it("reads a configured rate", () => {
    expect(
      configuredCommissionPerUnitMinor({
        PLATFORM_COMMISSION_PER_ITEM_MINOR: "250",
      }),
    ).toBe(250);
  });

  it("treats an empty value as unset rather than as zero", () => {
    expect(
      configuredCommissionPerUnitMinor({
        PLATFORM_COMMISSION_PER_ITEM_MINOR: "   ",
      }),
    ).toBe(100);
  });

  it("accepts an explicit zero", () => {
    expect(
      configuredCommissionPerUnitMinor({
        PLATFORM_COMMISSION_PER_ITEM_MINOR: "0",
      }),
    ).toBe(0);
  });

  it.each(["1.5", "-100", "one", "100x", "1e2"])(
    "refuses the malformed rate %s instead of falling back",
    (value) => {
      // Falling back would bill every seller the wrong amount quietly. A typo
      // in a deployment variable should stop the deployment.
      expect(() =>
        configuredCommissionPerUnitMinor({
          PLATFORM_COMMISSION_PER_ITEM_MINOR: value,
        }),
      ).toThrow(CommissionRateError);
    },
  );
});

describe("commissionForLines", () => {
  it("charges the rate once per item", () => {
    expect(
      commissionForLines([
        { quantity: 3, perUnitMinor: 100 },
        { quantity: 2, perUnitMinor: 100 },
      ]),
    ).toBe(500);
  });

  it("charges each line at the rate it was sold under", () => {
    // A basket placed either side of a rate change still bills each line at
    // the rate snapshotted onto it.
    expect(
      commissionForLines([
        { quantity: 1, perUnitMinor: 100 },
        { quantity: 1, perUnitMinor: 250 },
      ]),
    ).toBe(350);
  });

  it("charges nothing for no lines", () => {
    expect(commissionForLines([])).toBe(0);
  });

  it("charges nothing at a zero rate", () => {
    expect(commissionForLines([{ quantity: 10, perUnitMinor: 0 }])).toBe(0);
  });

  it.each([-1, 1.5])("refuses a quantity of %s", (quantity) => {
    expect(() => commissionForLines([{ quantity, perUnitMinor: 100 }])).toThrow(
      CommissionRateError,
    );
  });

  it("refuses a negative rate, which would pay the seller a commission", () => {
    expect(() =>
      commissionForLines([{ quantity: 1, perUnitMinor: -100 }]),
    ).toThrow(CommissionRateError);
  });
});

describe("cappedCommission", () => {
  it("leaves an ordinary commission alone", () => {
    expect(cappedCommission(500, 200_000)).toBe(500);
  });

  it("never charges more than the goods earned", () => {
    expect(cappedCommission(500, 50)).toBe(50);
  });

  it("charges nothing on goods worth nothing", () => {
    expect(cappedCommission(100, 0)).toBe(0);
  });

  it("caps exactly at the goods' value", () => {
    expect(cappedCommission(100, 100)).toBe(100);
  });

  it.each([-1, 2.5])("refuses goods of %s minor units", (goods) => {
    expect(() => cappedCommission(100, goods)).toThrow(CommissionRateError);
  });
});

describe("assertValidRate", () => {
  it("accepts a whole, non-negative rate", () => {
    expect(() => assertValidRate(0)).not.toThrow();
    expect(() => assertValidRate(100)).not.toThrow();
  });

  it.each([-1, 0.5, NaN, Infinity])("refuses %s", (rate) => {
    expect(() => assertValidRate(rate)).toThrow(CommissionRateError);
  });
});
