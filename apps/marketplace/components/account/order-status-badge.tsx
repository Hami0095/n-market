import type { OrderPaymentStatus, OrderStatus } from "@marketplace/types";
import { Badge, type BadgeProps } from "@marketplace/ui";

const ORDER_STATUS: Record<
  OrderStatus,
  { label: string; variant: BadgeProps["variant"] }
> = {
  NEW: { label: "New", variant: "info" },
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
  PENDING: { label: "Payment pending", variant: "warning" },
  AUTHORIZED: { label: "Payment authorised", variant: "info" },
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

export { ORDER_STATUS, PAYMENT_STATUS };
