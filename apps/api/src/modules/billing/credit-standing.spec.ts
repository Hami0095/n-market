import { SellerBillingStatus } from "@prisma/client";
import {
  CREDIT_STANDING,
  assessCredit,
  formatMinorUnits,
  hasCreditLimit,
  type CreditPosition,
} from "./credit-standing";

const position = (over: Partial<CreditPosition> = {}): CreditPosition => ({
  outstandingMinor: 0n,
  overdueMinor: 0n,
  creditLimitMinor: 0n,
  billingStatus: SellerBillingStatus.ACTIVE,
  ...over,
});

describe("hasCreditLimit", () => {
  it("reads zero as no limit agreed, not a limit of nothing", () => {
    // Every new seller starts at zero. Reading that as "may owe nothing" would
    // put the whole platform over its limit on the first delivery.
    expect(hasCreditLimit(0n)).toBe(false);
    expect(hasCreditLimit(1n)).toBe(true);
  });
});

describe("assessCredit", () => {
  it("is good when nothing is owed", () => {
    const assessment = assessCredit(position());
    expect(assessment.standing).toBe(CREDIT_STANDING.GOOD);
    expect(assessment.explanation).toMatch(/Nothing is outstanding/);
  });

  it("is good when money is owed but nothing is due yet", () => {
    const assessment = assessCredit(position({ outstandingMinor: 50_000n }));
    expect(assessment.standing).toBe(CREDIT_STANDING.GOOD);
  });

  it("is overdue as soon as any of it is past its date", () => {
    const assessment = assessCredit(
      position({ outstandingMinor: 50_000n, overdueMinor: 1n }),
    );
    expect(assessment.standing).toBe(CREDIT_STANDING.OVERDUE);
  });

  it("is over limit when the debt passes an agreed limit", () => {
    const assessment = assessCredit(
      position({ outstandingMinor: 50_001n, creditLimitMinor: 50_000n }),
    );
    expect(assessment.standing).toBe(CREDIT_STANDING.OVER_LIMIT);
  });

  it("allows owing exactly the limit", () => {
    // A limit is a ceiling the seller may reach, not one they may approach.
    const assessment = assessCredit(
      position({ outstandingMinor: 50_000n, creditLimitMinor: 50_000n }),
    );
    expect(assessment.standing).toBe(CREDIT_STANDING.GOOD);
    expect(String(assessment.headroomMinor)).toBe("0");
  });

  it("reports being over limit ahead of being overdue", () => {
    // Shown one line, a seller should be told the worse of the two facts.
    const assessment = assessCredit(
      position({
        outstandingMinor: 90_000n,
        overdueMinor: 90_000n,
        creditLimitMinor: 50_000n,
      }),
    );
    expect(assessment.standing).toBe(CREDIT_STANDING.OVER_LIMIT);
  });

  it("reports a suspension ahead of anything the arithmetic says", () => {
    // Somebody decided this. It is not for a sum to overrule.
    const assessment = assessCredit(
      position({ billingStatus: SellerBillingStatus.SUSPENDED }),
    );
    expect(assessment.standing).toBe(CREDIT_STANDING.SUSPENDED);
  });

  it("reports no headroom when no limit has been agreed", () => {
    // Null, not a large number: there is no ceiling to be short of.
    const assessment = assessCredit(position({ outstandingMinor: 50_000n }));
    expect(assessment.headroomMinor).toBeNull();
  });

  it("reports how much more may be owed under a limit", () => {
    const assessment = assessCredit(
      position({ outstandingMinor: 20_000n, creditLimitMinor: 50_000n }),
    );
    expect(String(assessment.headroomMinor)).toBe("30000");
  });

  it("reports negative headroom rather than clamping it", () => {
    // How far over matters; "over" alone does not say how much to collect.
    const assessment = assessCredit(
      position({ outstandingMinor: 70_000n, creditLimitMinor: 50_000n }),
    );
    expect(String(assessment.headroomMinor)).toBe("-20000");
  });

  it("treats a seller in credit as good standing", () => {
    const assessment = assessCredit(position({ outstandingMinor: -5_000n }));
    expect(assessment.standing).toBe(CREDIT_STANDING.GOOD);
  });
});

describe("formatMinorUnits", () => {
  it.each([
    [0n, "0.00"],
    [1n, "0.01"],
    [10n, "0.10"],
    [100n, "1.00"],
    [20_300n, "203.00"],
    [20_305n, "203.05"],
    [-250n, "-2.50"],
  ])("renders %s as %s", (minor, expected) => {
    expect(formatMinorUnits(minor)).toBe(expected);
  });

  it("stays exact past the range a float can hold", () => {
    // The reason this is integer arithmetic rather than a division by 100.
    expect(formatMinorUnits(9_007_199_254_740_993n)).toBe("90071992547409.93");
  });
});
