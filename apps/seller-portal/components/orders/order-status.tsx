import type { OrderPaymentStatus, OrderStatus } from "@marketplace/types";
import { Badge, type BadgeProps } from "@marketplace/ui";

export const ORDER_STATUS: Record<
  OrderStatus,
  { label: string; variant: BadgeProps["variant"] }
> = {
  NEW: { label: "New", variant: "lime" },
  ACCEPTED: { label: "Accepted", variant: "info" },
  PROCESSING: { label: "Processing", variant: "warning" },
  DISPATCHED: { label: "Dispatched", variant: "warning" },
  DELIVERED: { label: "Delivered", variant: "success" },
  COMPLETED: { label: "Completed", variant: "success" },
  CANCELLED: { label: "Cancelled", variant: "danger" },
};

const PAYMENT_STATUS: Record<
  OrderPaymentStatus,
  { label: string; variant: BadgeProps["variant"] }
> = {
  PENDING: { label: "Unpaid", variant: "warning" },
  AUTHORIZED: { label: "Authorised", variant: "info" },
  PAID: { label: "Paid", variant: "success" },
  FAILED: { label: "Payment failed", variant: "danger" },
  REFUNDED: { label: "Refunded", variant: "neutral" },
  PARTIALLY_REFUNDED: { label: "Partly refunded", variant: "neutral" },
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const config = ORDER_STATUS[status];
  return <Badge variant={config.variant}>{config.label}</Badge>;
}

export function PaymentStatusBadge({ status }: { status: OrderPaymentStatus }) {
  const config = PAYMENT_STATUS[status];
  return (
    <Badge variant={config.variant} size="sm">
      {config.label}
    </Badge>
  );
}

/**
 * The transitions a seller may make from a given status.
 *
 * The server is the authority on what is permitted; this only decides which
 * buttons to offer, so a seller is never shown an action that will be refused.
 */
export function nextActions(status: OrderStatus): Array<{
  status: OrderStatus;
  label: string;
  tone: "primary" | "outline" | "danger";
  /** Collects a courier and tracking number before the transition. */
  needsTracking?: boolean;
}> {
  switch (status) {
    case "NEW":
      return [
        { status: "ACCEPTED", label: "Accept order", tone: "primary" },
        { status: "CANCELLED", label: "Decline", tone: "danger" },
      ];
    case "ACCEPTED":
      return [
        { status: "PROCESSING", label: "Start packing", tone: "primary" },
        { status: "CANCELLED", label: "Cancel order", tone: "danger" },
      ];
    case "PROCESSING":
      return [
        {
          status: "DISPATCHED",
          label: "Mark dispatched",
          tone: "primary",
          needsTracking: true,
        },
        { status: "CANCELLED", label: "Cancel order", tone: "danger" },
      ];
    case "DISPATCHED":
      return [
        { status: "DELIVERED", label: "Mark delivered", tone: "primary" },
      ];
    case "DELIVERED":
      return [{ status: "COMPLETED", label: "Close order", tone: "outline" }];
    default:
      return [];
  }
}
