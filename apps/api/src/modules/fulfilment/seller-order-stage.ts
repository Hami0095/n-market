import { OrderStatus } from "@prisma/client";
import type { OrderStatus as PortalStage } from "@marketplace/types";

/**
 * How far along a seller's part of an order is.
 *
 * The portal shows seven stages; the database has five order statuses. The two
 * do not line up, and they do not need to: a stage is *derived* from the
 * seller order's status, its shipment, and whether the seller has closed it.
 *
 * The alternative — extending the database enum to seven — would change the
 * meaning of a column the buyer side, payments and reconciliation all read,
 * for the sake of two stages that are facts about a consignment rather than
 * about an order. `Shipment` already exists for exactly that, and already
 * carries the courier and tracking number the portal collects on dispatch.
 *
 * `RETURNED` is not one of the portal's stages. A return is a support action,
 * not something a seller does to their own order, so it is reachable through
 * the application service and not through the seller endpoint.
 */
export type SellerOrderStage = PortalStage | "RETURNED";

/** The values `Shipment.status` may hold. The column is free text. */
export const SHIPMENT_STAGE = {
  PENDING: "PENDING",
  PACKING: "PACKING",
  DISPATCHED: "DISPATCHED",
  DELIVERED: "DELIVERED",
  CANCELLED: "CANCELLED",
} as const;

export type ShipmentStage =
  (typeof SHIPMENT_STAGE)[keyof typeof SHIPMENT_STAGE];

/**
 * Which stage a seller order may move to from the one it is in.
 *
 * Data rather than a chain of ifs, so the whole set of legal moves can be read
 * at once. Anything not listed is refused — including every move out of a
 * terminal stage, which is what stops a delivered order being delivered again
 * and billed twice at the business level, before idempotency has to catch it
 * at the ledger level.
 */
export const ALLOWED_STAGES: Readonly<
  Record<SellerOrderStage, readonly SellerOrderStage[]>
> = Object.freeze({
  NEW: ["ACCEPTED", "CANCELLED"],
  ACCEPTED: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["DISPATCHED", "CANCELLED"],
  DISPATCHED: ["DELIVERED"],
  DELIVERED: ["COMPLETED", "RETURNED"],
  COMPLETED: ["RETURNED"],
  CANCELLED: [],
  RETURNED: [],
});

/** The stages a seller may ask for. A return is not one of them. */
export const SELLER_REQUESTABLE_STAGES: readonly PortalStage[] = [
  "ACCEPTED",
  "PROCESSING",
  "DISPATCHED",
  "DELIVERED",
  "COMPLETED",
  "CANCELLED",
];

/**
 * Works out which stage a seller order is at.
 *
 * Derived every time from the rows that record what actually happened, rather
 * than stored alongside them. A stored stage would be a second account of the
 * same facts, free to disagree with the first.
 */
export function stageOf(sellerOrder: {
  status: OrderStatus;
  completedAt: Date | null;
  shipment: { status: string } | null;
}): SellerOrderStage {
  switch (sellerOrder.status) {
    case OrderStatus.CANCELLED:
      return "CANCELLED";
    case OrderStatus.REFUNDED:
      return "RETURNED";
    case OrderStatus.FULFILLED:
      return sellerOrder.completedAt ? "COMPLETED" : "DELIVERED";
    case OrderStatus.CONFIRMED:
      switch (sellerOrder.shipment?.status) {
        case SHIPMENT_STAGE.DISPATCHED:
        case SHIPMENT_STAGE.DELIVERED:
          return "DISPATCHED";
        case SHIPMENT_STAGE.PACKING:
          return "PROCESSING";
        default:
          return "ACCEPTED";
      }
    case OrderStatus.PENDING:
      return "NEW";
  }
}

/** The seller order status a stage implies. Null leaves it where it is. */
export function statusForStage(stage: SellerOrderStage): OrderStatus | null {
  switch (stage) {
    case "ACCEPTED":
      return OrderStatus.CONFIRMED;
    case "DELIVERED":
    case "COMPLETED":
      return OrderStatus.FULFILLED;
    case "CANCELLED":
      return OrderStatus.CANCELLED;
    case "RETURNED":
      return OrderStatus.REFUNDED;
    // Packing and dispatch are facts about the consignment, not the order.
    case "PROCESSING":
    case "DISPATCHED":
    case "NEW":
      return null;
  }
}

/** The shipment status a stage implies. Null leaves it where it is. */
export function shipmentStatusForStage(
  stage: SellerOrderStage,
): ShipmentStage | null {
  switch (stage) {
    case "ACCEPTED":
      return SHIPMENT_STAGE.PENDING;
    case "PROCESSING":
      return SHIPMENT_STAGE.PACKING;
    case "DISPATCHED":
      return SHIPMENT_STAGE.DISPATCHED;
    case "DELIVERED":
    case "COMPLETED":
      return SHIPMENT_STAGE.DELIVERED;
    case "CANCELLED":
      return SHIPMENT_STAGE.CANCELLED;
    case "NEW":
    case "RETURNED":
      return null;
  }
}

/** Dispatch is the one stage that needs more than a button press. */
export function requiresTracking(stage: SellerOrderStage): boolean {
  return stage === "DISPATCHED";
}

/**
 * Whether reaching this stage releases the seller's stock back to the shelf.
 *
 * Only cancellation does. A return is settled through a refund rather than by
 * quietly putting goods that may never come back on sale again.
 */
export function restocks(stage: SellerOrderStage): boolean {
  return stage === "CANCELLED";
}

/** The order the portal lays the ladder out in. */
export const STAGE_ORDER: readonly PortalStage[] = [
  "NEW",
  "ACCEPTED",
  "PROCESSING",
  "DISPATCHED",
  "DELIVERED",
  "COMPLETED",
];
