import { SellerBillingStatus } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import type { BillingEventsService } from "./billing-events.service";
import { CREDIT_STANDING, type CreditAssessment } from "./credit-standing";
import type { SellerCreditService } from "./seller-credit.service";
import {
  SellerTradingStatusService,
  configuredEnforcement,
} from "./seller-trading-status.service";

const STORE = "11111111-1111-1111-1111-111111111111";

function fakes(standing: CreditAssessment["standing"]) {
  const recorded: Array<Record<string, unknown>> = [];

  const credit = {
    standingFor: async (): Promise<CreditAssessment> => ({
      standing,
      outstandingMinor: 400_000n,
      overdueMinor: 0n,
      creditLimitMinor: 100_000n,
      headroomMinor: -300_000n,
      explanation: "over",
    }),
  };

  return {
    service: new SellerTradingStatusService(
      {} as unknown as PrismaService,
      credit as unknown as SellerCreditService,
      {
        record: async (input: Record<string, unknown>) => {
          recorded.push(input);
          return null;
        },
      } as unknown as BillingEventsService,
    ),
    recorded,
  };
}

describe("configuredEnforcement", () => {
  it("is off when nothing is set", () => {
    // A platform that started refusing orders because a variable was absent
    // would cost its sellers money for a deployment detail.
    expect(configuredEnforcement({})).toBe("off");
  });

  it.each(["block", "BLOCK", " block "])("reads %s as block", (value) => {
    expect(configuredEnforcement({ BILLING_CREDIT_ENFORCEMENT: value })).toBe(
      "block",
    );
  });

  it("reads warn as warn", () => {
    expect(configuredEnforcement({ BILLING_CREDIT_ENFORCEMENT: "warn" })).toBe(
      "warn",
    );
  });

  it("reads anything it does not recognise as off", () => {
    // Including "true", "yes" and "1", which a well-meaning operator might
    // write and which must not be guessed into meaning block.
    expect(configuredEnforcement({ BILLING_CREDIT_ENFORCEMENT: "true" })).toBe(
      "off",
    );
  });
});

describe("SellerTradingStatusService.decide", () => {
  const withEnforcement = async (
    value: string | undefined,
    work: () => Promise<void>,
  ) => {
    const before = process.env.BILLING_CREDIT_ENFORCEMENT;
    if (value === undefined) delete process.env.BILLING_CREDIT_ENFORCEMENT;
    else process.env.BILLING_CREDIT_ENFORCEMENT = value;
    try {
      await work();
    } finally {
      if (before === undefined) delete process.env.BILLING_CREDIT_ENFORCEMENT;
      else process.env.BILLING_CREDIT_ENFORCEMENT = before;
    }
  };

  it("lets an over-limit seller trade when enforcement is off", async () => {
    await withEnforcement(undefined, async () => {
      const { service } = fakes(CREDIT_STANDING.OVER_LIMIT);
      const decision = await service.decide(STORE);
      expect(decision.mayTrade).toBe(true);
    });
  });

  it("records the breach even when it does not act on it", async () => {
    // So that switching enforcement on is not the first time anybody finds out
    // which sellers it would affect.
    await withEnforcement(undefined, async () => {
      const { service, recorded } = fakes(CREDIT_STANDING.OVER_LIMIT);
      await service.decide(STORE);
      expect(recorded.map((row) => row.kind)).toContain(
        "CREDIT_LIMIT_EXCEEDED",
      );
    });
  });

  it("stops an over-limit seller when enforcement is block", async () => {
    await withEnforcement("block", async () => {
      const { service } = fakes(CREDIT_STANDING.OVER_LIMIT);
      const decision = await service.decide(STORE);
      expect(decision.mayTrade).toBe(false);
    });
  });

  it("stops a suspended seller when enforcement is block", async () => {
    await withEnforcement("block", async () => {
      const { service } = fakes(CREDIT_STANDING.SUSPENDED);
      const decision = await service.decide(STORE);
      expect(decision.mayTrade).toBe(false);
    });
  });

  it("lets a merely overdue seller keep trading", async () => {
    // Being late is not being over the limit. Stopping a shop for one late
    // statement would cost both sides more than it collects.
    await withEnforcement("block", async () => {
      const { service } = fakes(CREDIT_STANDING.OVERDUE);
      const decision = await service.decide(STORE);
      expect(decision.mayTrade).toBe(true);
    });
  });

  it("never names what the seller owes", async () => {
    // A shopper has no business being handed another business's position.
    await withEnforcement("block", async () => {
      const { service } = fakes(CREDIT_STANDING.OVER_LIMIT);
      const decision = await service.decide(STORE);
      expect(decision.reason).not.toMatch(/400|owes|limit|PKR|outstanding/);
    });
  });

  it("warns without blocking when enforcement is warn", async () => {
    await withEnforcement("warn", async () => {
      const { service, recorded } = fakes(CREDIT_STANDING.OVER_LIMIT);
      const decision = await service.decide(STORE);
      expect(decision.mayTrade).toBe(true);
      expect(recorded).toHaveLength(1);
    });
  });

  it("checks nothing at all when enforcement is off", async () => {
    // `blocked` short-circuits, so a basket does not pay for a credit lookup
    // per seller on a platform that is not enforcing anything.
    await withEnforcement(undefined, async () => {
      const { service, recorded } = fakes(CREDIT_STANDING.OVER_LIMIT);
      const blocked = await service.blocked([STORE, STORE]);
      expect(blocked).toEqual([]);
      expect(recorded).toHaveLength(0);
    });
  });

  it("checks each store in a basket once", async () => {
    await withEnforcement("block", async () => {
      const { service, recorded } = fakes(CREDIT_STANDING.OVER_LIMIT);
      const blocked = await service.blocked([STORE, STORE, STORE]);
      expect(blocked).toHaveLength(1);
      expect(recorded).toHaveLength(1);
    });
  });

  it("is a no-op for a seller in good standing", async () => {
    await withEnforcement("block", async () => {
      const { service, recorded } = fakes(CREDIT_STANDING.GOOD);
      expect(await service.blocked([STORE])).toEqual([]);
      expect(recorded).toHaveLength(0);
    });
  });
});

describe("SellerBillingStatus", () => {
  it("has a suspended state for the standing to read", () => {
    expect(SellerBillingStatus.SUSPENDED).toBe("SUSPENDED");
  });
});
