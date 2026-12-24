import { Badge, Button, Card, Separator } from "@marketplace/ui";
import { ArrowLeft, MapPin, Truck } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "../../../../components/account/order-status-badge";
import { OrderTimeline } from "../../../../components/account/order-timeline";
import { ApiError, ordersApi } from "../../../../lib/api";
import { forwardedAuth } from "../../../../lib/api/server-auth";
import {
  formatDateTime,
  formatMoney,
  formatPhone,
} from "../../../../lib/format";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ reference: string }> };

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { reference } = await params;
  return { title: `Order ${reference}` };
}

export default async function OrderDetailPage({ params }: PageProps) {
  const { reference } = await params;

  let order;
  try {
    // This page renders on the server, where the browser's cookie jar is not
    // in play: the session has to be forwarded explicitly.
    order = await ordersApi.getOrder(reference, await forwardedAuth());
  } catch (error) {
    // A signed-out visitor is not the same thing as a missing order, and
    // saying "not found" for both hides real orders behind a 404.
    if (
      error instanceof ApiError &&
      (error.status === 401 || error.status === 403)
    )
      redirect(`/login?next=/account/orders/${encodeURIComponent(reference)}`);
    notFound();
  }

  const { delivery, totals } = order;

  return (
    <div>
      <Button asChild variant="ghost" size="sm" className="-ml-3 mb-4">
        <Link href="/account/orders">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          All orders
        </Link>
      </Button>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-headline font-medium tracking-tight tabular-nums">
            {order.reference}
          </h1>
          <p className="mt-2 text-sm text-neutral-500">
            Placed {formatDateTime(order.placedAt)} ·{" "}
            <Link
              href={`/creator/${order.store.username}`}
              className="font-medium text-ink underline decoration-neutral-300 underline-offset-2 hover:decoration-ink"
            >
              {order.store.name}
            </Link>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <OrderStatusBadge status={order.status} />
          <PaymentStatusBadge status={order.paymentStatus} />
          <Badge variant="outline" size="sm">
            {order.paymentMethod === "COD" ? "Cash on delivery" : "Paid online"}
          </Badge>
        </div>
      </header>

      {order.cancellation ? (
        <Card
          variant="bordered"
          className="mt-7 border-danger/30 bg-danger-soft"
        >
          <h2 className="text-sm font-medium text-danger">Order cancelled</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-danger/90">
            {order.cancellation.reason}
          </p>
          <p className="mt-2 text-xs text-danger/80">
            Cancelled {formatDateTime(order.cancellation.cancelledAt)} · Refund:{" "}
            {order.cancellation.refundStatus === "REFUNDED"
              ? "returned to your original payment method"
              : order.cancellation.refundStatus === "PENDING"
                ? "being processed"
                : "not applicable"}
          </p>
        </Card>
      ) : null}

      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_22rem] lg:gap-14">
        <div className="space-y-10">
          <section>
            <h2 className="text-title font-medium tracking-tight">Progress</h2>
            <Card className="mt-5">
              <OrderTimeline timeline={order.timeline} />
            </Card>
          </section>

          <section>
            <h2 className="text-title font-medium tracking-tight">Items</h2>
            <ul className="mt-5 divide-y divide-neutral-200 border-y border-neutral-200">
              {order.items.map((item) => (
                <li key={item.id} className="flex gap-4 py-4">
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
                    {item.productSlug ? (
                      <Link
                        href={`/product/${item.productSlug}`}
                        className="text-sm font-medium leading-snug hover:underline"
                      >
                        {item.name}
                      </Link>
                    ) : (
                      <p className="text-sm font-medium leading-snug">
                        {item.name}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-neutral-500">
                      {item.variantName ? `${item.variantName} · ` : ""}
                      Qty {item.quantity} · {formatMoney(item.unitPrice)} each
                    </p>
                  </div>
                  <span className="text-sm font-medium tabular-nums">
                    {formatMoney(item.lineTotal)}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs leading-relaxed text-neutral-500">
              These details are a record of the order as it was placed. If the
              seller later changes a product&rsquo;s name or price, this order
              is unaffected.
            </p>
          </section>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
          <Card variant="raised" padding="lg">
            <h2 className="text-sm font-medium">Payment summary</h2>
            <Separator className="my-4" />
            <dl className="space-y-2.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-neutral-500">Subtotal</dt>
                <dd className="tabular-nums">{formatMoney(totals.subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Delivery</dt>
                <dd className="tabular-nums">
                  {formatMoney(totals.deliveryFee)}
                </dd>
              </div>
              {Number(totals.platformFee.amount) > 0 ? (
                <div className="flex justify-between">
                  <dt className="text-neutral-500">Platform fee</dt>
                  <dd className="tabular-nums">
                    {formatMoney(totals.platformFee)}
                  </dd>
                </div>
              ) : null}
              {Number(totals.discount.amount) > 0 ? (
                <div className="flex justify-between">
                  <dt className="text-neutral-500">Discount</dt>
                  <dd className="tabular-nums text-success">
                    −{formatMoney(totals.discount)}
                  </dd>
                </div>
              ) : null}
            </dl>
            <Separator className="my-4" />
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium">Total</span>
              <span className="text-lg font-medium tabular-nums">
                {formatMoney(totals.total)}
              </span>
            </div>
          </Card>

          <Card padding="lg">
            <h2 className="flex items-center gap-2 text-sm font-medium">
              <MapPin className="h-4 w-4 text-neutral-400" aria-hidden="true" />
              Delivery address
            </h2>
            <address className="mt-3 text-sm not-italic leading-relaxed text-neutral-600">
              {order.customer.name}
              <br />
              {delivery.addressLine1}
              <br />
              {delivery.addressLine2 ? (
                <>
                  {delivery.addressLine2}
                  <br />
                </>
              ) : null}
              {delivery.city}, {delivery.province}
              {delivery.postalCode ? ` ${delivery.postalCode}` : ""}
              <br />
              <span className="tabular-nums">
                {formatPhone(order.customer.phone)}
              </span>
            </address>
            {delivery.instructions ? (
              <p className="mt-3 rounded-md bg-neutral-100 p-3 text-xs leading-relaxed text-neutral-600">
                {delivery.instructions}
              </p>
            ) : null}
          </Card>

          {delivery.trackingNumber ? (
            <Card padding="lg">
              <h2 className="flex items-center gap-2 text-sm font-medium">
                <Truck
                  className="h-4 w-4 text-neutral-400"
                  aria-hidden="true"
                />
                Courier
              </h2>
              <p className="mt-3 text-sm text-neutral-600">
                {delivery.courier}
              </p>
              <p className="mt-1 text-sm font-medium tabular-nums">
                {delivery.trackingNumber}
              </p>
            </Card>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
