"use client";

import {
  Avatar,
  AvatarFallback,
  Button,
  Card,
  EmptyState,
  Input,
  Skeleton,
  formatDate,
  formatMoney,
  formatPhone,
  initialsFrom,
  pluralize,
} from "@marketplace/ui";
import { useQuery } from "@tanstack/react-query";
import { Search, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PageHeading } from "../../components/layout/portal-shell";
import { customersApi } from "../../lib/api";

/**
 * The seller's customers.
 *
 * Only people who have ordered from this seller appear here. The scoping is
 * enforced by the server — the portal has no way to request another seller's
 * customers.
 */
export default function CustomersPage() {
  const [term, setTerm] = useState("");

  const customers = useQuery({
    queryKey: ["seller-customers", term],
    queryFn: () => customersApi.listCustomers({ q: term || undefined }),
    retry: false,
  });

  const items = customers.data ?? [];

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
      <PageHeading
        title="Customers"
        description="Everyone who has ordered from your store, and what they bought."
      />

      <div className="mt-8 flex justify-end">
        <div className="w-full sm:w-64">
          <label className="sr-only" htmlFor="customer-search">
            Search customers
          </label>
          <Input
            id="customer-search"
            type="search"
            inputSize="sm"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Name, phone or email"
            leading={<Search className="h-4 w-4" aria-hidden="true" />}
          />
        </div>
      </div>

      <Card padding="none" className="mt-5 overflow-hidden">
        {customers.isPending ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-14 w-full" />
            ))}
          </div>
        ) : customers.isError ? (
          <EmptyState
            variant="inline"
            icon={<Users className="h-6 w-6" aria-hidden="true" />}
            title="We couldn't load your customers"
            description="The service didn't respond. Nothing has been lost."
            action={
              <Button
                onClick={() => customers.refetch()}
                loading={customers.isFetching}
              >
                Try again
              </Button>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            variant="inline"
            icon={<Users className="h-6 w-6" aria-hidden="true" />}
            title={term ? `No customer matches "${term}"` : "No customers yet"}
            description={
              term
                ? "Try a different name or number."
                : "Your first customer appears here as soon as someone orders."
            }
          />
        ) : (
          <ul className="divide-y divide-neutral-200">
            {items.map((customer) => (
              <li key={customer.id}>
                <Link
                  href={`/customers/${customer.id}`}
                  className="flex items-center gap-4 px-4 py-3.5 transition-colors duration-150 hover:bg-neutral-50 sm:px-5"
                >
                  <Avatar size="sm">
                    <AvatarFallback>
                      {initialsFrom(customer.name)}
                    </AvatarFallback>
                  </Avatar>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {customer.name}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-neutral-500 tabular-nums">
                      {formatPhone(customer.phone)}
                      {customer.city ? ` · ${customer.city}` : ""}
                    </p>
                  </div>

                  <div className="hidden text-right sm:block">
                    <p className="text-xs text-neutral-500 tabular-nums">
                      {pluralize(customer.totalOrders, "order")}
                    </p>
                    <p className="mt-0.5 text-xs text-neutral-400">
                      Last {formatDate(customer.lastOrderAt)}
                    </p>
                  </div>

                  <span className="shrink-0 text-sm font-medium tabular-nums">
                    {formatMoney(customer.totalSpent)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
