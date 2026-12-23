import { Button, Card, EmptyState, Separator } from "@marketplace/ui";
import { ArrowRight, Package } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "../../../components/account/order-status-badge";
import { ordersApi, settled } from "../../../lib/api";
import { forwardedAuth } from "../../../lib/api/server-auth";
import { formatDate, formatMoney, pluralize } from "../../../lib/format";

export const metadata: Metadata = { title: "Your orders" };
export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  // Rendered on the server: forward the session, or the API sees an anonymous
  // request, answers 401, and the list silently reports no orders at all.
  const page = await settled(
    ordersApi.listOrders({}, await forwardedAuth()),
    { items: [], page: 1, pageSize: 0, total: 0, hasMore: false },
    "orders",
  );

  return (
    <div>
      <header className="pb-4">
        <h2 className="text-sm font-medium">Your orders</h2>
        <p className="mt-0.5 text-xs text-neutral-500">
          Every order you have placed, newest first.
        </p>
      </header>

      {page.items.length === 0 ? (
        <EmptyState
          icon={<Package className="h-6 w-6" aria-hidden="true" />}
          title="No orders yet"
          description="Once you buy something, you'll be able to follow it from the seller's workshop to your door."
          action={
            <Button asChild>
              <Link href="/products">Start shopping</Link>
            </Button>
          }
        />
      ) : (
        <ul className="space-y-3">
          {page.items.map((order) => (
            <li key={order.id}>
              <Card padding="none" interactive className="overflow-hidden">
                <Link
                  href={`/account/orders/${order.reference}`}
                  className="block p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="relative h-16 w-13 shrink-0 overflow-hidden rounded-md bg-neutral-100">
                        {order.thumbnailUrl ? (
                          <Image
                            src={order.thumbnailUrl}
                            alt=""
                            fill
                            sizes="52px"
                            className="object-cover"
                          />
                        ) : null}
                      </div>
                      <div>
                        <p className="text-sm font-medium tabular-nums">
                          {order.reference}
                        </p>
                        <p className="mt-0.5 text-xs text-neutral-500">
                          {order.store.name} · {formatDate(order.placedAt)}
                        </p>
                        <p className="mt-0.5 text-xs text-neutral-500 tabular-nums">
                          {pluralize(order.itemCount, "item")}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      <OrderStatusBadge status={order.status} />
                      <PaymentStatusBadge status={order.paymentStatus} />
                    </div>
                  </div>

                  <Separator className="my-4" />

                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium tabular-nums">
                      {formatMoney(order.totals.total)}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500">
                      Track order
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
