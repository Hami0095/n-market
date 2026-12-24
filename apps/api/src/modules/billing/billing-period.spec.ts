import {
  assertPeriod,
  assertWeekday,
  BillingPeriodError,
  invoiceNumber,
  isComplete,
  isoWeekday,
  lastCompleteWeek,
  weekContaining,
  weekStart,
} from "./billing-period";

// 2026-12-24 is a Thursday.
const THURSDAY = new Date("2026-12-24T03:00:00.000Z");
const MONDAY = new Date("2026-12-21T00:00:00.000Z");
const STORE = "11111111-2222-3333-4444-555555555555";

describe("isoWeekday", () => {
  it("counts Monday as 1 and Sunday as 7", () => {
    expect(isoWeekday(MONDAY)).toBe(1);
    expect(isoWeekday(THURSDAY)).toBe(4);
    expect(isoWeekday(new Date("2026-12-27T00:00:00.000Z"))).toBe(7);
  });
});

describe("weekStart", () => {
  it("goes back to the most recent Monday, at midnight UTC", () => {
    expect(weekStart(THURSDAY, 1).toISOString()).toBe(
      "2026-12-21T00:00:00.000Z",
    );
  });

  it("stays put when the date is already the weekday, at midnight", () => {
    expect(weekStart(MONDAY, 1).toISOString()).toBe("2026-12-21T00:00:00.000Z");
  });

  it("goes back nearly a week when the weekday has only just passed", () => {
    // Asking for a Friday cycle on a Thursday means last Friday, six days back.
    expect(weekStart(THURSDAY, 5).toISOString()).toBe(
      "2026-12-18T00:00:00.000Z",
    );
  });

  it("strips the time of day", () => {
    expect(
      weekStart(new Date("2026-12-21T23:59:59.999Z"), 1).toISOString(),
    ).toBe("2026-12-21T00:00:00.000Z");
  });

  it.each([0, 8, 1.5, NaN])("refuses the weekday %s", (weekday) => {
    expect(() => weekStart(THURSDAY, weekday)).toThrow(BillingPeriodError);
    expect(() => assertWeekday(weekday)).toThrow(BillingPeriodError);
  });
});

describe("lastCompleteWeek", () => {
  it("is the week before the one now running", () => {
    const period = lastCompleteWeek(THURSDAY, 1);
    expect(period.start.toISOString()).toBe("2026-12-14T00:00:00.000Z");
    expect(period.end.toISOString()).toBe("2026-12-21T00:00:00.000Z");
  });

  it("never covers an hour that has not happened", () => {
    // Billing a period that is still running would be a statement of something
    // still changing, and a delivery an hour later would have nowhere to go.
    const period = lastCompleteWeek(THURSDAY, 1);
    expect(period.end.getTime()).toBeLessThanOrEqual(THURSDAY.getTime());
    expect(isComplete(period, THURSDAY)).toBe(true);
  });

  it("is exactly seven days long", () => {
    const period = lastCompleteWeek(THURSDAY, 1);
    expect(period.end.getTime() - period.start.getTime()).toBe(
      7 * 24 * 60 * 60 * 1000,
    );
  });

  it("tiles with the week that follows it, leaving no gap and no overlap", () => {
    const period = lastCompleteWeek(THURSDAY, 1);
    const next = weekContaining(THURSDAY, 1);
    expect(next.start.getTime()).toBe(period.end.getTime());
  });
});

describe("weekContaining", () => {
  it("brackets the date it is given", () => {
    const period = weekContaining(THURSDAY, 1);
    expect(period.start.getTime()).toBeLessThanOrEqual(THURSDAY.getTime());
    expect(period.end.getTime()).toBeGreaterThan(THURSDAY.getTime());
  });

  it("puts an instant exactly on the boundary in the week beginning", () => {
    // Half-open: the end is excluded, so no instant falls in two periods.
    const period = weekContaining(MONDAY, 1);
    expect(period.start.toISOString()).toBe("2026-12-21T00:00:00.000Z");
    expect(period.end.toISOString()).toBe("2026-12-28T00:00:00.000Z");
  });

  it("is not complete while it is still running", () => {
    expect(isComplete(weekContaining(THURSDAY, 1), THURSDAY)).toBe(false);
  });
});

describe("assertPeriod", () => {
  it("accepts a period that runs forwards", () => {
    expect(() => assertPeriod({ start: MONDAY, end: THURSDAY })).not.toThrow();
  });

  it("refuses a period of no length", () => {
    expect(() => assertPeriod({ start: MONDAY, end: MONDAY })).toThrow(
      BillingPeriodError,
    );
  });

  it("refuses a period that runs backwards", () => {
    expect(() => assertPeriod({ start: THURSDAY, end: MONDAY })).toThrow(
      BillingPeriodError,
    );
  });
});

describe("invoiceNumber", () => {
  it("is the same for the same store and period", () => {
    const period = lastCompleteWeek(THURSDAY, 1);
    expect(invoiceNumber(STORE, period)).toBe(invoiceNumber(STORE, period));
  });

  it("names the period it covers", () => {
    expect(invoiceNumber(STORE, lastCompleteWeek(THURSDAY, 1))).toBe(
      "INV-20261214-11111111",
    );
  });

  it("differs between stores and between periods", () => {
    const period = lastCompleteWeek(THURSDAY, 1);
    const other = "99999999-2222-3333-4444-555555555555";
    expect(invoiceNumber(other, period)).not.toBe(invoiceNumber(STORE, period));
    expect(invoiceNumber(STORE, weekContaining(THURSDAY, 1))).not.toBe(
      invoiceNumber(STORE, period),
    );
  });

  it("carries only part of the store id, not the whole of it", () => {
    expect(invoiceNumber(STORE, lastCompleteWeek(THURSDAY, 1))).not.toContain(
      STORE.replace(/-/g, "").toUpperCase(),
    );
  });

  it("fits the column it is stored in", () => {
    expect(
      invoiceNumber(STORE, lastCompleteWeek(THURSDAY, 1)).length,
    ).toBeLessThanOrEqual(40);
  });
});
