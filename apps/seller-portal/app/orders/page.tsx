"use client";

import type { OrderStatus } from "@marketplace/types";
import {
  Button,
  Card,
  EmptyState,
  Input,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
  formatMoney,
  formatRelative,
} from "@marketplace/ui";
import { useQuery } from "@tanstack/react-query";
import { Receipt, Search } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Suspense, useState } from "react";
import { PageHeading } from "../../components/layout/portal-shell";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "../../components/orders/order-status";
import { ordersApi } from "../../lib/api";

const TABS: Array<{ value: OrderStatus | "ALL"; label: string }> = [
  { value: "ALL", label: "All" },
  { value: "NEW", label: "New" },
  { value: "ACCEPTED", label: "Accepted" },
  { value: "PROCESSING", label: "Processing" },
  { value: "DISPATCHED", label: "Dispatched" },
  { value: "DELIVERED", label: "Delivered" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8">
          <Skeleton className="h-10 w-48" />
        </div>
      }
    >
      <OrdersScreen />
    </Suspense>
  );
}

function OrdersScreen() {
  const [status, setStatus] = useState<OrderStatus | "ALL">("ALL");
  const [term, setTerm] = useState("");

  const orders = useQuery({
    queryKey: ["seller-orders", status, term],
    queryFn: () => ordersApi.listOrders({ status, q: term || undefined }),
    retry: false,
  });

  const newCount = useQuery({
    queryKey: ["seller-orders", "NEW", ""],
    queryFn: () => ordersApi.listOrders({ status: "NEW" }),
    retry: false,
  });

  const items = orders.data ?? [];

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
      <PageHeading
        title="Orders"
        description="Accept, pack and dispatch. Customers see each step as you make it."
      />

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={status}
          onValueChange={(next) => setStatus(next as OrderStatus | "ALL")}
        >
          <TabsList className="border-b-0">
            {TABS.map((tab) => (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                count={tab.value === "NEW" ? newCount.data?.length : undefined}
              >
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="w-full sm:w-56">
          <label className="sr-only" htmlFor="order-search">
            Search by order reference
          </label>
          <Input
            id="order-search"
            type="search"
            inputSize="sm"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="SC-10428"
            leading={<Search className="h-4 w-4" aria-hidden="true" />}
          />
        </div>
      </div>

      <Card padding="none" className="mt-6 overflow-hidden">
        {orders.isPending ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-16 w-full" />
            ))}
          </div>
        ) : orders.isError ? (
          <EmptyState
            variant="inline"
            icon={<Receipt className="h-6 w-6" aria-hidden="true" />}
            title="We couldn't load your orders"
            description="The order service didn't respond. No orders have been lost."
            action={
              <Button
                onClick={() => orders.refetch()}
                loading={orders.isFetching}
              >
                Try again
              </Button>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            variant="inline"
            icon={<Receipt className="h-6 w-6" aria-hidden="true" />}
            title={
              term
                ? `No order matches "${term}"`
                : status === "ALL"
                  ? "No orders yet"
                  : `Nothing ${TABS.find((tab) => tab.value === status)?.label.toLowerCase()}`
            }
            description={
              term
                ? "Check the reference and try again."
                : status === "ALL"
                  ? "Publish your storefront and share the link — orders arrive here."
                  : "Orders move through these stages as you work on them."
            }
          />
        ) : (
          <ul className="divide-y divide-neutral-200">
            {items.map((order) => (
              <li key={order.id}>
                <Link
                  href={`/orders/${order.reference}`}
                  className="flex items-center gap-4 px-4 py-3.5 transition-colors duration-150 hover:bg-neutral-50 sm:px-5"
                >
                  <div className="relative h-14 w-11 shrink-0 overflow-hidden rounded-md bg-neutral-100">
                    {order.thumbnailUrl ? (
                      <Image
                        src={order.thumbnailUrl}
                        alt=""
                        fill
                        sizes="44px"
                        className="object-cover"
                      />
                    ) : null}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium tabular-nums">
                      {order.reference}
                    </p>
                    <p className="mt-0.5 text-xs text-neutral-500 tabular-nums">
                      {order.itemCount === 1
                        ? "1 item"
                        : `${order.itemCount} items`}{" "}
                      · {formatRelative(order.placedAt)}
                    </p>
                  </div>

                  <span className="hidden text-sm font-medium tabular-nums sm:block">
                    {formatMoney(order.totals.total)}
                  </span>

                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <OrderStatusBadge status={order.status} />
                    <PaymentStatusBadge status={order.paymentStatus} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
