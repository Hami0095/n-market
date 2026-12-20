"use client";

import type { OrderStatus } from "@marketplace/types";
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogPresence,
  EmptyState,
  Field,
  Input,
  Separator,
  Skeleton,
  Textarea,
  formatDateTime,
  formatMoney,
  formatPhone,
  toast,
} from "@marketplace/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, MapPin, Phone, Receipt, Truck, User } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { use, useState } from "react";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
  nextActions,
} from "../../../components/orders/order-status";
import { ordersApi } from "../../../lib/api";

/**
 * Order detail and fulfilment.
 *
 * Status changes are requested from the server, which decides whether the
 * transition is allowed and returns the resulting order. The screen renders
 * what comes back rather than assuming the change succeeded.
 */
export default function SellerOrderPage({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  const { reference } = use(params);
  const queryClient = useQueryClient();
  const [trackingFor, setTrackingFor] = useState<OrderStatus | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [courier, setCourier] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [cancelReason, setCancelReason] = useState("");

  const order = useQuery({
    queryKey: ["seller-order", reference],
    queryFn: () => ordersApi.getOrder(reference),
    retry: false,
  });

  const statusMutation = useMutation({
    mutationFn: ({
      status,
      options,
    }: {
      status: OrderStatus;
      options?: { courier?: string; trackingNumber?: string; reason?: string };
    }) => ordersApi.updateOrderStatus(reference, status, options ?? {}),
    onSuccess: (updated) => {
      queryClient.setQueryData(["seller-order", reference], updated);
      void queryClient.invalidateQueries({ queryKey: ["seller-orders"] });
      toast.success("Order updated", {
        description: `${reference} is now ${updated.status.toLowerCase()}.`,
      });
      setTrackingFor(null);
      setCancelOpen(false);
    },
    onError: (error) =>
      toast.error("Couldn't update the order", {
        description:
          error instanceof Error
            ? error.message
            : "The order is unchanged. Please try again.",
      }),
  });

  if (order.isPending) {
    return (
      <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-10">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="mt-8 h-64 w-full" />
      </div>
    );
  }

  if (order.isError) {
    return (
      <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-10">
        <EmptyState
          icon={<Receipt className="h-6 w-6" aria-hidden="true" />}
          title="We couldn't load this order"
          description="It may not exist, or the order service didn't respond."
          action={
            <Button asChild variant="outline">
              <Link href="/orders">Back to orders</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const data = order.data;
  const actions = nextActions(data.status);

  return (
    <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-10">
      <Button asChild variant="ghost" size="sm" className="-ml-3 mb-5">
        <Link href="/orders">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Orders
        </Link>
      </Button>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-headline font-medium tracking-tight tabular-nums">
            {data.reference}
          </h1>
          <p className="mt-2 text-sm text-neutral-500">
            Placed {formatDateTime(data.placedAt)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Status badge animates when the order moves on. */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={data.status}
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              <OrderStatusBadge status={data.status} />
            </motion.div>
          </AnimatePresence>
          <PaymentStatusBadge status={data.paymentStatus} />
          <Badge variant="outline" size="sm">
            {data.paymentMethod === "COD" ? "Cash on delivery" : "Paid online"}
          </Badge>
        </div>
      </header>

      {/* Actions --------------------------------------------------- */}
      {actions.length > 0 ? (
        <Card padding="lg" className="mt-7 border-lime bg-lime/10">
          <h2 className="text-sm font-medium">What happens next</h2>
          <p className="mt-1 text-xs leading-relaxed text-neutral-600">
            {data.status === "NEW"
              ? "The customer is waiting for you to accept. Check you have the stock before you do."
              : data.status === "PROCESSING"
                ? "Once the courier has it, mark it dispatched and add the tracking number."
                : "Keep the customer informed by moving the order along as you go."}
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {actions.map((action) => (
              <Button
                key={action.status}
                variant={
                  action.tone === "primary"
                    ? "solid"
                    : action.tone === "danger"
                      ? "outline"
                      : "outline"
                }
                className={
                  action.tone === "danger"
                    ? "border-danger/40 text-danger hover:bg-danger-soft"
                    : undefined
                }
                loading={
                  statusMutation.isPending &&
                  statusMutation.variables?.status === action.status
                }
                onClick={() => {
                  if (action.status === "CANCELLED") {
                    setCancelOpen(true);
                  } else if (action.needsTracking) {
                    setTrackingFor(action.status);
                  } else {
                    statusMutation.mutate({ status: action.status });
                  }
                }}
              >
                {action.label}
              </Button>
            ))}
          </div>
        </Card>
      ) : null}

      {data.cancellation ? (
        <Card className="mt-7 border-danger/30 bg-danger-soft">
          <h2 className="text-sm font-medium text-danger">Order cancelled</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-danger/90">
            {data.cancellation.reason}
          </p>
          <p className="mt-2 text-xs text-danger/80">
            {formatDateTime(data.cancellation.cancelledAt)} · Refund:{" "}
            {data.cancellation.refundStatus.toLowerCase()}
          </p>
        </Card>
      ) : null}

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_20rem]">
        {/* Items -------------------------------------------------- */}
        <section>
          <h2 className="text-sm font-medium">Items to pack</h2>
          <Card padding="none" className="mt-4 overflow-hidden">
            <ul className="divide-y divide-neutral-200">
              {data.items.map((item) => (
                <li key={item.id} className="flex gap-4 p-4">
                  <div className="relative h-20 w-16 shrink-0 overflow-hidden rounded-md bg-neutral-100">
                    {item.imageUrl ? (
                      <Image
                        src={item.imageUrl}
                        alt=""
                        fill
                        sizes="64px"
                        className="object-cover"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium leading-snug">
                      {item.name}
                    </p>
                    <p className="mt-1 text-xs text-neutral-500">
                      {item.variantName ? `${item.variantName} · ` : ""}
                      {item.sku ? `${item.sku} · ` : ""}Qty {item.quantity}
                    </p>
                  </div>
                  <span className="text-sm font-medium tabular-nums">
                    {formatMoney(item.lineTotal)}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <p className="mt-3 text-xs leading-relaxed text-neutral-500">
            These names and prices are the snapshot taken when the order was
            placed. Editing the product now will not change this order.
          </p>
        </section>

        {/* Customer and delivery ---------------------------------- */}
        <aside className="space-y-5">
          <Card padding="lg">
            <h2 className="flex items-center gap-2 text-sm font-medium">
              <User className="h-4 w-4 text-neutral-400" aria-hidden="true" />
              Customer
            </h2>
            <p className="mt-3 text-sm font-medium">{data.customer.name}</p>
            <a
              href={`tel:${data.customer.phone}`}
              className="mt-1.5 flex items-center gap-2 text-sm tabular-nums text-neutral-600 underline-offset-4 hover:underline"
            >
              <Phone
                className="h-3.5 w-3.5 text-neutral-400"
                aria-hidden="true"
              />
              {formatPhone(data.customer.phone)}
            </a>
            {data.customer.email ? (
              <a
                href={`mailto:${data.customer.email}`}
                className="mt-1 block break-all text-sm text-neutral-600 underline-offset-4 hover:underline"
              >
                {data.customer.email}
              </a>
            ) : null}
          </Card>

          <Card padding="lg">
            <h2 className="flex items-center gap-2 text-sm font-medium">
              <MapPin className="h-4 w-4 text-neutral-400" aria-hidden="true" />
              Deliver to
            </h2>
            <address className="mt-3 text-sm not-italic leading-relaxed text-neutral-600">
              {data.delivery.addressLine1}
              <br />
              {data.delivery.addressLine2 ? (
                <>
                  {data.delivery.addressLine2}
                  <br />
                </>
              ) : null}
              {data.delivery.city}, {data.delivery.province}
              {data.delivery.postalCode ? ` ${data.delivery.postalCode}` : ""}
            </address>
            {data.delivery.instructions ? (
              <p className="mt-3 rounded-md bg-warning-soft p-3 text-xs leading-relaxed text-warning">
                {data.delivery.instructions}
              </p>
            ) : null}
            {data.delivery.trackingNumber ? (
              <>
                <Separator className="my-4" />
                <p className="flex items-center gap-2 text-xs text-neutral-500">
                  <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                  {data.delivery.courier}
                </p>
                <p className="mt-1 text-sm font-medium tabular-nums">
                  {data.delivery.trackingNumber}
                </p>
              </>
            ) : null}
          </Card>

          <Card padding="lg">
            <h2 className="text-sm font-medium">Payment</h2>
            <Separator className="my-4" />
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-neutral-500">Subtotal</dt>
                <dd className="tabular-nums">
                  {formatMoney(data.totals.subtotal)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Delivery</dt>
                <dd className="tabular-nums">
                  {formatMoney(data.totals.deliveryFee)}
                </dd>
              </div>
              {Number(data.totals.platformFee.amount) > 0 ? (
                <div className="flex justify-between">
                  <dt className="text-neutral-500">Platform fee</dt>
                  <dd className="tabular-nums">
                    −{formatMoney(data.totals.platformFee)}
                  </dd>
                </div>
              ) : null}
            </dl>
            <Separator className="my-4" />
            <div className="flex justify-between">
              <span className="text-sm font-medium">Order total</span>
              <span className="text-sm font-medium tabular-nums">
                {formatMoney(data.totals.total)}
              </span>
            </div>
          </Card>
        </aside>
      </div>

      {/* Dispatch dialog ------------------------------------------ */}
      <Dialog
        open={trackingFor !== null}
        onOpenChange={(open) => !open && setTrackingFor(null)}
      >
        <DialogPresence open={trackingFor !== null}>
          <DialogContent
            title="Mark as dispatched"
            description="Add the courier details so the customer can follow their parcel."
            size="sm"
            footer={
              <>
                <Button variant="ghost" onClick={() => setTrackingFor(null)}>
                  Cancel
                </Button>
                <Button
                  loading={statusMutation.isPending}
                  disabled={!courier.trim() || !trackingNumber.trim()}
                  onClick={() =>
                    trackingFor &&
                    statusMutation.mutate({
                      status: trackingFor,
                      options: {
                        courier: courier.trim(),
                        trackingNumber: trackingNumber.trim(),
                      },
                    })
                  }
                >
                  Mark dispatched
                </Button>
              </>
            }
          >
            <div className="grid gap-4">
              <Field label="Courier">
                {(props) => (
                  <Input
                    {...props}
                    value={courier}
                    onChange={(event) => setCourier(event.target.value)}
                    placeholder="Leopards Courier"
                  />
                )}
              </Field>
              <Field label="Tracking number">
                {(props) => (
                  <Input
                    {...props}
                    value={trackingNumber}
                    onChange={(event) => setTrackingNumber(event.target.value)}
                    placeholder="LC884210973"
                  />
                )}
              </Field>
            </div>
          </DialogContent>
        </DialogPresence>
      </Dialog>

      {/* Cancel dialog -------------------------------------------- */}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogPresence open={cancelOpen}>
          <DialogContent
            title="Cancel this order?"
            description="The customer is told immediately. If they have already paid, a refund is started."
            size="sm"
            footer={
              <>
                <Button variant="ghost" onClick={() => setCancelOpen(false)}>
                  Keep order
                </Button>
                <Button
                  variant="danger"
                  loading={statusMutation.isPending}
                  disabled={cancelReason.trim().length < 5}
                  onClick={() =>
                    statusMutation.mutate({
                      status: "CANCELLED",
                      options: { reason: cancelReason.trim() },
                    })
                  }
                >
                  Cancel order
                </Button>
              </>
            }
          >
            <Field
              label="Reason"
              hint="Shared with the customer, so keep it brief and factual."
            >
              {(props) => (
                <Textarea
                  {...props}
                  value={cancelReason}
                  onChange={(event) => setCancelReason(event.target.value)}
                  rows={3}
                  placeholder="The size they ordered sold out before we could pack it."
                />
              )}
            </Field>
          </DialogContent>
        </DialogPresence>
      </Dialog>
    </div>
  );
}
