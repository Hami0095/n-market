"use client";

import {
  Button,
  Card,
  EmptyState,
  Input,
  PageTransition,
  Skeleton,
  formatDateTime,
  formatMoney,
} from "@marketplace/ui";
import { useQuery } from "@tanstack/react-query";
import { Receipt, Search } from "lucide-react";
import { useState } from "react";
import { adminApi } from "../../lib/api";
import { AdminHeading } from "../../components/layout/admin-shell";
import { PageBody } from "../../components/layout/page-body";
import { OrderBadge } from "../../components/common/status";

/**
 * Platform-wide order overview.
 *
 * Read-only on purpose: order status belongs to the seller who is fulfilling
 * it. Administration intervenes through disputes and refunds, not by editing
 * someone else's fulfilment.
 */
export default function AdminOrdersPage() {
  const [q, setQ] = useState("");
  const orders = useQuery({
    queryKey: ["admin", "orders", { q }],
    queryFn: () => adminApi.listOrders({ q }),
  });

  const rows = orders.data ?? [];

  return (
    <PageTransition>
      <PageBody>
        <AdminHeading
          title="Orders"
          description="Every order placed across the marketplace. Fulfilment stays with the seller."
        />

        <Input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Search by reference or store"
          aria-label="Search orders"
          leading={<Search className="h-4 w-4" aria-hidden="true" />}
          className="mt-6 w-full sm:w-80"
        />

        {orders.isLoading ? (
          <div className="mt-6 space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 rounded-lg" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            className="mt-10"
            icon={<Receipt className="h-5 w-5" aria-hidden="true" />}
            title="No orders match this search"
            description="Nothing matches that reference or store name. Clear the search to see every order on the platform."
            action={
              <Button variant="outline" onClick={() => setQ("")}>
                Clear search
              </Button>
            }
          />
        ) : (
          <ul className="mt-6 space-y-2">
            {rows.map((order) => (
              <li key={order.id}>
                <Card
                  padding="md"
                  className="flex flex-wrap items-center gap-4 sm:flex-nowrap"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-mono text-sm">{order.reference}</p>
                      <OrderBadge status={order.status} />
                    </div>
                    <p className="mt-0.5 truncate text-xs text-neutral-500">
                      {order.store.name} · {order.itemCount} item
                      {order.itemCount === 1 ? "" : "s"} ·{" "}
                      {formatDateTime(order.placedAt)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium">
                      {formatMoney(order.totals.total)}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {order.paymentMethod === "COD"
                        ? "Cash on delivery"
                        : "Online"}{" "}
                      · {order.paymentStatus.toLowerCase()}
                    </p>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </PageBody>
    </PageTransition>
  );
}
