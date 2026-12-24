import { OrderStatus } from "@prisma/client";
import {
  ALLOWED_STAGES,
  SELLER_REQUESTABLE_STAGES,
  SHIPMENT_STAGE,
  requiresTracking,
  restocks,
  shipmentStatusForStage,
  stageOf,
  statusForStage,
  type SellerOrderStage,
} from "./seller-order-stage";

const at = (
  status: OrderStatus,
  shipment: string | null = null,
  completedAt: Date | null = null,
) =>
  stageOf({
    status,
    completedAt,
    shipment: shipment ? { status: shipment } : null,
  });

describe("stageOf", () => {
  it("reads a pending order as new", () => {
    expect(at(OrderStatus.PENDING)).toBe("NEW");
  });

  it("reads a confirmed order with no consignment as accepted", () => {
    expect(at(OrderStatus.CONFIRMED)).toBe("ACCEPTED");
    expect(at(OrderStatus.CONFIRMED, SHIPMENT_STAGE.PENDING)).toBe("ACCEPTED");
  });

  it("reads the consignment for the stages the order does not record", () => {
    expect(at(OrderStatus.CONFIRMED, SHIPMENT_STAGE.PACKING)).toBe(
      "PROCESSING",
    );
    expect(at(OrderStatus.CONFIRMED, SHIPMENT_STAGE.DISPATCHED)).toBe(
      "DISPATCHED",
    );
  });

  it("trusts the order over the consignment once it is delivered", () => {
    // A shipment marked delivered while the order is still confirmed is a
    // half-finished transition, and the order is the authority.
    expect(at(OrderStatus.CONFIRMED, SHIPMENT_STAGE.DELIVERED)).toBe(
      "DISPATCHED",
    );
    expect(at(OrderStatus.FULFILLED, SHIPMENT_STAGE.DELIVERED)).toBe(
      "DELIVERED",
    );
  });

  it("tells a delivered order from a closed one", () => {
    expect(at(OrderStatus.FULFILLED, SHIPMENT_STAGE.DELIVERED)).toBe(
      "DELIVERED",
    );
    expect(
      at(OrderStatus.FULFILLED, SHIPMENT_STAGE.DELIVERED, new Date()),
    ).toBe("COMPLETED");
  });

  it("reads a cancelled order as cancelled and a refunded one as returned", () => {
    expect(at(OrderStatus.CANCELLED)).toBe("CANCELLED");
    expect(at(OrderStatus.REFUNDED)).toBe("RETURNED");
  });

  it("ignores a stale consignment on a cancelled order", () => {
    expect(at(OrderStatus.CANCELLED, SHIPMENT_STAGE.DISPATCHED)).toBe(
      "CANCELLED",
    );
  });
});

describe("the stage ladder", () => {
  it("lets an order run the whole way through", () => {
    const path: SellerOrderStage[] = [
      "NEW",
      "ACCEPTED",
      "PROCESSING",
      "DISPATCHED",
      "DELIVERED",
      "COMPLETED",
    ];
    for (let i = 0; i < path.length - 1; i += 1)
      expect(ALLOWED_STAGES[path[i]]).toContain(path[i + 1]);
  });

  it("never allows a move out of a terminal stage", () => {
    // This is what stops a delivered order being billed twice at the business
    // level, before idempotency has to catch it at the ledger level.
    expect(ALLOWED_STAGES.CANCELLED).toEqual([]);
    expect(ALLOWED_STAGES.RETURNED).toEqual([]);
  });

  it("never allows a stage to lead back to itself", () => {
    for (const [from, tos] of Object.entries(ALLOWED_STAGES))
      expect(tos).not.toContain(from);
  });

  it("never allows a step backwards down the ladder", () => {
    const rank: Record<string, number> = {
      NEW: 0,
      ACCEPTED: 1,
      PROCESSING: 2,
      DISPATCHED: 3,
      DELIVERED: 4,
      COMPLETED: 5,
    };
    for (const [from, tos] of Object.entries(ALLOWED_STAGES))
      for (const to of tos)
        if (rank[from] !== undefined && rank[to] !== undefined)
          expect(rank[to]).toBeGreaterThan(rank[from]);
  });

  it("lets an order be cancelled only before it has been sent", () => {
    expect(ALLOWED_STAGES.NEW).toContain("CANCELLED");
    expect(ALLOWED_STAGES.ACCEPTED).toContain("CANCELLED");
    expect(ALLOWED_STAGES.PROCESSING).toContain("CANCELLED");
    expect(ALLOWED_STAGES.DISPATCHED).not.toContain("CANCELLED");
    expect(ALLOWED_STAGES.DELIVERED).not.toContain("CANCELLED");
  });

  it("does not offer a return to the seller", () => {
    // A seller unwinding a bill they are the one paying is a support action.
    expect(SELLER_REQUESTABLE_STAGES).not.toContain("RETURNED");
    expect(SELLER_REQUESTABLE_STAGES).not.toContain("NEW");
  });

  it("reaches a return only from a delivered or closed order", () => {
    expect(ALLOWED_STAGES.DELIVERED).toContain("RETURNED");
    expect(ALLOWED_STAGES.COMPLETED).toContain("RETURNED");
    expect(ALLOWED_STAGES.PROCESSING).not.toContain("RETURNED");
  });

  it("cannot be mutated at runtime", () => {
    expect(Object.isFrozen(ALLOWED_STAGES)).toBe(true);
  });
});

describe("what a stage implies", () => {
  it("leaves the order's status alone for consignment-only stages", () => {
    expect(statusForStage("PROCESSING")).toBeNull();
    expect(statusForStage("DISPATCHED")).toBeNull();
  });

  it("maps the stages that are about the order", () => {
    expect(statusForStage("ACCEPTED")).toBe(OrderStatus.CONFIRMED);
    expect(statusForStage("DELIVERED")).toBe(OrderStatus.FULFILLED);
    expect(statusForStage("COMPLETED")).toBe(OrderStatus.FULFILLED);
    expect(statusForStage("CANCELLED")).toBe(OrderStatus.CANCELLED);
    expect(statusForStage("RETURNED")).toBe(OrderStatus.REFUNDED);
  });

  it("round-trips every stage the ladder can reach", () => {
    // Deriving a stage and then re-deriving it from what it implies must give
    // the same stage back, or a transition would move an order sideways.
    for (const stage of ["ACCEPTED", "DELIVERED", "CANCELLED"] as const) {
      const status = statusForStage(stage);
      expect(status).not.toBeNull();
      expect(
        stageOf({
          status: status!,
          completedAt: null,
          shipment: { status: shipmentStatusForStage(stage) ?? "PENDING" },
        }),
      ).toBe(stage);
    }
  });

  it("asks for tracking on dispatch and nowhere else", () => {
    expect(requiresTracking("DISPATCHED")).toBe(true);
    for (const stage of [
      "ACCEPTED",
      "PROCESSING",
      "DELIVERED",
      "COMPLETED",
      "CANCELLED",
    ] as const)
      expect(requiresTracking(stage)).toBe(false);
  });

  it("restocks a cancellation but not a return", () => {
    expect(restocks("CANCELLED")).toBe(true);
    expect(restocks("RETURNED")).toBe(false);
    expect(restocks("DELIVERED")).toBe(false);
  });
});
