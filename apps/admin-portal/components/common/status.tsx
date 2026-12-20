import { Badge } from "@marketplace/ui";
import type {
  DisputeStatus,
  ModerationStatus,
  OrderStatus,
  SellerVerificationStatus,
} from "@marketplace/types";

type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "ink";

const VERIFICATION: Record<
  SellerVerificationStatus,
  { label: string; tone: Tone }
> = {
  PENDING: { label: "Awaiting review", tone: "warning" },
  VERIFIED: { label: "Verified", tone: "success" },
  REJECTED: { label: "Rejected", tone: "danger" },
  SUSPENDED: { label: "Suspended", tone: "danger" },
};

const MODERATION: Record<ModerationStatus, { label: string; tone: Tone }> = {
  PENDING: { label: "Pending", tone: "warning" },
  APPROVED: { label: "Approved", tone: "success" },
  REJECTED: { label: "Rejected", tone: "danger" },
};

const DISPUTE: Record<DisputeStatus, { label: string; tone: Tone }> = {
  OPEN: { label: "Open", tone: "danger" },
  UNDER_REVIEW: { label: "Under review", tone: "warning" },
  RESOLVED: { label: "Resolved", tone: "success" },
  REJECTED: { label: "Claim rejected", tone: "neutral" },
};

const ORDER: Record<OrderStatus, { label: string; tone: Tone }> = {
  NEW: { label: "New", tone: "info" },
  ACCEPTED: { label: "Accepted", tone: "info" },
  PROCESSING: { label: "Processing", tone: "info" },
  DISPATCHED: { label: "Dispatched", tone: "warning" },
  DELIVERED: { label: "Delivered", tone: "success" },
  COMPLETED: { label: "Completed", tone: "success" },
  CANCELLED: { label: "Cancelled", tone: "danger" },
};

export function VerificationBadge({
  status,
}: {
  status: SellerVerificationStatus;
}) {
  const { label, tone } = VERIFICATION[status];
  return <Badge variant={tone}>{label}</Badge>;
}

export function ModerationBadge({ status }: { status: ModerationStatus }) {
  const { label, tone } = MODERATION[status];
  return <Badge variant={tone}>{label}</Badge>;
}

export function DisputeBadge({ status }: { status: DisputeStatus }) {
  const { label, tone } = DISPUTE[status];
  return <Badge variant={tone}>{label}</Badge>;
}

export function OrderBadge({ status }: { status: OrderStatus }) {
  const { label, tone } = ORDER[status];
  return <Badge variant={tone}>{label}</Badge>;
}
