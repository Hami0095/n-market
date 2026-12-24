import type { BillingEvent } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { BillingNotificationsService } from "./billing-notifications.service";
import type { BillingEventsService } from "./billing-events.service";

const STORE = "11111111-1111-1111-1111-111111111111";

const event = (over: Partial<BillingEvent> = {}): BillingEvent =>
  ({
    id: "event-1",
    storeId: STORE,
    kind: "INVOICE_ISSUED",
    occurredAt: new Date("2026-12-22T00:00:00.000Z"),
    payload: { number: "INV-1", amountMinor: "20300" },
    actorId: null,
    notifiedAt: null,
    createdAt: new Date(),
    ...over,
  }) as BillingEvent;

function fakes(
  options: { billingEmail?: string | null; pending?: BillingEvent[] } = {},
) {
  const marked: string[][] = [];

  const prisma = {
    sellerBillingProfile: {
      findUnique: async () =>
        options.billingEmail === null
          ? { billingEmail: null, legalName: "Test Shop" }
          : {
              billingEmail: options.billingEmail ?? "shop@example.test",
              legalName: "Test Shop",
            },
    },
  };

  const events = {
    pendingNotifications: async () => options.pending ?? [],
    markNotified: async (ids: string[]) => {
      marked.push(ids);
    },
  };

  return {
    service: new BillingNotificationsService(
      prisma as unknown as PrismaService,
      events as unknown as BillingEventsService,
    ),
    marked,
  };
}

describe("BillingNotificationsService.compose", () => {
  it("renders the amount from minor units, exact to the paisa", async () => {
    const { service } = fakes();
    const message = await service.compose(event());
    expect(message?.body).toContain("PKR 203.00");
  });

  it("sends nothing when the seller has no billing email", async () => {
    // Not an error. Nothing can be sent, and the event stays unnotified so it
    // goes out when an address is added.
    const { service } = fakes({ billingEmail: null });
    expect(await service.compose(event())).toBeNull();
  });

  it("sends nothing for a platform-wide event", async () => {
    const { service } = fakes();
    expect(await service.compose(event({ storeId: null }))).toBeNull();
  });

  it("tells a seller their payment was received", async () => {
    const { service } = fakes();
    const message = await service.compose(
      event({
        kind: "PAYMENT_CONFIRMED",
        payload: { amountMinor: "20300", reference: "DEP-1" },
      }),
    );
    expect(message?.subject).toMatch(/received your payment/i);
    expect(message?.body).toContain("DEP-1");
  });

  it("reassures a seller whose payout failed that the money is still theirs", async () => {
    // The first thing they will worry about.
    const { service } = fakes();
    const message = await service.compose(
      event({ kind: "PAYOUT_FAILED", payload: { amountMinor: "50000" } }),
    );
    expect(message?.body).toMatch(/still owed to you/i);
  });

  it("tells a seller nothing was taken when a payment is rejected", async () => {
    const { service } = fakes();
    const message = await service.compose(
      event({
        kind: "PAYMENT_REJECTED",
        payload: { reference: "DEP-1", reason: "No transfer found" },
      }),
    );
    expect(message?.body).toMatch(/Nothing has been taken/i);
  });

  it("falls back to something true for a kind it has no wording for", async () => {
    const { service } = fakes();
    const message = await service.compose(event({ kind: "SOMETHING_NEW" }));
    expect(message?.subject).toBe("An update on your billing");
  });
});

describe("BillingNotificationsService.dispatch", () => {
  it("marks only what it actually sent", async () => {
    const { service, marked } = fakes({ pending: [event()] });

    const sent = await service.dispatch();

    expect(sent).toHaveLength(1);
    expect(marked[0]).toEqual(["event-1"]);
  });

  it("leaves an unsendable event unnotified", async () => {
    // Marked-but-not-sent is a seller who is never told; sent-twice is an
    // annoyance. This is the right way round.
    const { service, marked } = fakes({
      pending: [event()],
      billingEmail: null,
    });

    expect(await service.dispatch()).toHaveLength(0);
    expect(marked[0] ?? []).toEqual([]);
  });

  it("does nothing when there is nothing pending", async () => {
    const { service, marked } = fakes({ pending: [] });
    expect(await service.dispatch()).toEqual([]);
    expect(marked).toHaveLength(0);
  });
});
