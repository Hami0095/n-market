"use client";

import {
  Avatar,
  AvatarFallback,
  Button,
  Card,
  EmptyState,
  Separator,
  Skeleton,
  formatDate,
  formatMoney,
  formatPhone,
  initialsFrom,
  pluralize,
} from "@marketplace/ui";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Mail, MapPin, Phone, Users } from "lucide-react";
import Link from "next/link";
import { use } from "react";
import { OrderStatusBadge } from "../../../components/orders/order-status";
import { customersApi } from "../../../lib/api";

export default function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);

  const customer = useQuery({
    queryKey: ["seller-customer", id],
    queryFn: () => customersApi.getCustomer(id),
    retry: false,
  });

  if (customer.isPending) {
    return (
      <div className="mx-auto max-w-4xl px-5 py-8 sm:px-8 sm:py-10">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="mt-8 h-64 w-full" />
      </div>
    );
  }

  if (customer.isError) {
    return (
      <div className="mx-auto max-w-4xl px-5 py-8 sm:px-8 sm:py-10">
        <EmptyState
          icon={<Users className="h-6 w-6" aria-hidden="true" />}
          title="We couldn't load this customer"
          description="They may have no orders with you, or the service didn't respond."
          action={
            <Button asChild variant="outline">
              <Link href="/customers">Back to customers</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const data = customer.data;

  return (
    <div className="mx-auto max-w-4xl px-5 py-8 sm:px-8 sm:py-10">
      <Button asChild variant="ghost" size="sm" className="-ml-3 mb-5">
        <Link href="/customers">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Customers
        </Link>
      </Button>

      <header className="flex items-center gap-4">
        <Avatar size="lg">
          <AvatarFallback>{initialsFrom(data.name)}</AvatarFallback>
        </Avatar>
        <div>
          <h1 className="text-headline font-medium tracking-tight">
            {data.name}
          </h1>
          <p className="mt-1.5 text-sm text-neutral-500 tabular-nums">
            {pluralize(data.totalOrders, "order")} ·{" "}
            {formatMoney(data.totalSpent)} spent · first ordered{" "}
            {formatDate(data.firstOrderAt)}
          </p>
        </div>
      </header>

      <div className="mt-9 grid gap-8 lg:grid-cols-[1fr_18rem]">
        <section>
          <h2 className="text-sm font-medium">Order history</h2>
          <Card padding="none" className="mt-4 overflow-hidden">
            {data.orders.length === 0 ? (
              <EmptyState
                variant="inline"
                title="No orders on record"
                description="This customer has not completed an order with you."
              />
            ) : (
              <ul className="divide-y divide-neutral-200">
                {data.orders.map((order) => (
                  <li key={order.id}>
                    <Link
                      href={`/orders/${order.reference}`}
                      className="flex items-center gap-4 px-4 py-3.5 transition-colors duration-150 hover:bg-neutral-50"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium tabular-nums">
                          {order.reference}
                        </p>
                        <p className="mt-0.5 text-xs text-neutral-500 tabular-nums">
                          {formatDate(order.placedAt)} ·{" "}
                          {pluralize(order.itemCount, "item")}
                        </p>
                      </div>
                      <span className="text-sm font-medium tabular-nums">
                        {formatMoney(order.totals.total)}
                      </span>
                      <OrderStatusBadge status={order.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>

        <aside>
          <Card padding="lg">
            <h2 className="text-sm font-medium">Contact</h2>
            <Separator className="my-4" />
            <a
              href={`tel:${data.phone}`}
              className="flex items-center gap-2.5 text-sm tabular-nums text-neutral-600 underline-offset-4 hover:underline"
            >
              <Phone
                className="h-4 w-4 shrink-0 text-neutral-400"
                aria-hidden="true"
              />
              {formatPhone(data.phone)}
            </a>
            {data.email ? (
              <a
                href={`mailto:${data.email}`}
                className="mt-2.5 flex items-center gap-2.5 break-all text-sm text-neutral-600 underline-offset-4 hover:underline"
              >
                <Mail
                  className="h-4 w-4 shrink-0 text-neutral-400"
                  aria-hidden="true"
                />
                {data.email}
              </a>
            ) : null}

            {data.addresses.length > 0 ? (
              <>
                <Separator className="my-4" />
                <h3 className="flex items-center gap-2 text-sm font-medium">
                  <MapPin
                    className="h-4 w-4 text-neutral-400"
                    aria-hidden="true"
                  />
                  Addresses
                </h3>
                <ul className="mt-3 space-y-3">
                  {data.addresses.map((address, index) => (
                    <li
                      key={index}
                      className="text-sm leading-relaxed text-neutral-600"
                    >
                      {address.line1}
                      {address.line2 ? (
                        <>
                          <br />
                          {address.line2}
                        </>
                      ) : null}
                      <br />
                      {address.city}, {address.province}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </Card>
        </aside>
      </div>
    </div>
  );
}
