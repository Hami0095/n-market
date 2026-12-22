"use client";

import {
  Badge,
  Button,
  Card,
  EmptyState,
  Separator,
  Skeleton,
  formatDate,
  formatRelative,
} from "@marketplace/ui";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Boxes,
  CircleAlert,
  ExternalLink,
  Images,
  Receipt,
  UserPlus,
  Users,
} from "lucide-react";
import Link from "next/link";
import { config } from "../lib/config";
import { ordersApi, productsApi, sellerApi } from "../lib/api";

/**
 * Seller overview.
 *
 * Deliberately NOT an analytics dashboard: no charts, no revenue graphs, no
 * conversion metrics. It answers one question — "what needs my attention right
 * now?" — and otherwise gets out of the way.
 */
export default function OverviewPage() {
  const store = useQuery({
    queryKey: ["seller-store"],
    queryFn: () => sellerApi.getMyStore(),
    retry: false,
  });

  const orders = useQuery({
    queryKey: ["seller-orders", "NEW"],
    queryFn: () => ordersApi.listOrders({ status: "NEW" }),
    retry: false,
  });

  const recentOrders = useQuery({
    queryKey: ["seller-orders", "ALL"],
    queryFn: () => ordersApi.listOrders({ status: "ALL" }),
    retry: false,
  });

  const drafts = useQuery({
    queryKey: ["seller-products", "DRAFT"],
    queryFn: () => productsApi.listMyProducts({ status: "DRAFT" }),
    retry: false,
  });

  // A count, deliberately. Not a chart, not a trend — see the note above.
  const audience = useQuery({
    queryKey: ["seller-audience"],
    queryFn: () => sellerApi.getAudience(),
    retry: false,
  });

  const firstName = store.data?.name.split(" ")[0];

  return (
    <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-12">
      <header>
        <p className="text-overline font-medium uppercase tracking-[0.14em] text-neutral-400">
          Seller workspace
        </p>
        <h1 className="mt-2 text-headline font-medium tracking-tight">
          {store.isPending ? (
            <Skeleton className="h-9 w-64" />
          ) : (
            `Welcome back${firstName ? `, ${firstName}` : ""}`
          )}
        </h1>
        {store.data ? (
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-neutral-500">
            <Badge
              variant={store.data.published ? "success" : "warning"}
              size="sm"
            >
              {store.data.published ? "Storefront live" : "Not published"}
            </Badge>
            <span>·</span>
            <a
              href={config.storefrontUrl(store.data.username)}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1.5 underline decoration-neutral-300 underline-offset-2 hover:decoration-ink"
            >
              {config
                .storefrontUrl(store.data.username)
                .replace(/^https?:\/\//, "")}
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            {audience.data ? (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  {audience.data.followerCount === 1
                    ? "1 follower"
                    : `${audience.data.followerCount} followers`}
                </span>
              </>
            ) : null}
          </p>
        ) : null}
      </header>

      {store.isError ? (
        <Card className="mt-8 border-danger/30 bg-danger-soft">
          <h2 className="flex items-center gap-2 text-sm font-medium text-danger">
            <CircleAlert className="h-4 w-4" aria-hidden="true" />
            We couldn&rsquo;t load your store
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-danger/90">
            The seller service didn&rsquo;t respond. Your store and its data are
            safe — this is a connection problem.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => store.refetch()}
            loading={store.isFetching}
          >
            Try again
          </Button>
        </Card>
      ) : null}

      {/* Needs attention ------------------------------------------- */}
      <section className="mt-10">
        <h2 className="text-sm font-medium">Needs your attention</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <AttentionCard
            icon={Receipt}
            count={orders.data?.length}
            loading={orders.isPending}
            singular="new order to accept"
            plural="new orders to accept"
            emptyLabel="No new orders right now"
            href="/orders?status=NEW"
            cta="Review orders"
          />
          <AttentionCard
            icon={Boxes}
            count={drafts.data?.length}
            loading={drafts.isPending}
            singular="draft needs pricing"
            plural="drafts need pricing"
            emptyLabel="No unfinished drafts"
            href="/products?status=DRAFT"
            cta="Finish drafts"
          />
        </div>
      </section>

      {/* Shortcuts -------------------------------------------------- */}
      <section className="mt-10">
        <h2 className="text-sm font-medium">Jump to</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            { href: "/products/new", label: "Add a product", icon: Boxes },
            {
              href: "/content",
              label: "Your Instagram posts",
              icon: Images,
            },
            { href: "/customers", label: "See your customers", icon: Users },
          ].map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="group flex items-center gap-3 rounded-lg border border-neutral-200 bg-surface p-4 text-sm font-medium shadow-subtle transition-[border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-neutral-300 hover:shadow-raised motion-safe:hover:-translate-y-0.5"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-lime/30">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="flex-1">{label}</span>
              <ArrowRight
                className="h-3.5 w-3.5 text-neutral-400 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          ))}
        </div>
      </section>

      {/* Recent activity -------------------------------------------- */}
      <section className="mt-10">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium">Recent activity</h2>
          <Button asChild variant="ghost" size="sm">
            <Link href="/orders">
              All orders
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>

        <Card padding="none" className="mt-4 overflow-hidden">
          {recentOrders.isPending ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className="h-10 w-full" />
              ))}
            </div>
          ) : (recentOrders.data ?? []).length === 0 ? (
            <EmptyState
              variant="inline"
              icon={<Receipt className="h-6 w-6" aria-hidden="true" />}
              title="No orders yet"
              description="When a customer orders, it shows up here and in Orders."
            />
          ) : (
            <ul className="divide-y divide-neutral-200">
              {(recentOrders.data ?? []).slice(0, 6).map((order) => (
                <li key={order.id}>
                  <Link
                    href={`/orders/${order.reference}`}
                    className="flex items-center gap-4 px-5 py-3.5 text-sm transition-colors hover:bg-neutral-50"
                  >
                    <span className="font-medium tabular-nums">
                      {order.reference}
                    </span>
                    <span className="flex-1 truncate text-neutral-500">
                      {order.itemCount === 1
                        ? "1 item"
                        : `${order.itemCount} items`}
                    </span>
                    <span
                      className="hidden text-xs text-neutral-400 sm:inline"
                      title={formatDate(order.placedAt)}
                    >
                      {formatRelative(order.placedAt)}
                    </span>
                    <Badge
                      variant={order.status === "NEW" ? "lime" : "neutral"}
                      size="sm"
                    >
                      {order.status.toLowerCase()}
                    </Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      <Separator className="my-10" />

      <p className="text-xs leading-relaxed text-neutral-500">
        Looking for sales figures? This workspace is built for running the shop
        — products, orders, customers and your storefront. Reporting is
        deliberately not part of it.
      </p>
    </div>
  );
}

function AttentionCard({
  icon: Icon,
  count,
  loading,
  singular,
  plural,
  emptyLabel,
  href,
  cta,
}: {
  icon: React.ComponentType<{ className?: string }>;
  count: number | undefined;
  loading: boolean;
  singular: string;
  plural: string;
  emptyLabel: string;
  href: string;
  cta: string;
}) {
  const hasWork = (count ?? 0) > 0;

  return (
    <Card
      padding="lg"
      className={hasWork ? "border-lime bg-lime/10" : undefined}
    >
      <span className="grid h-8 w-8 place-items-center rounded-md bg-surface">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      {loading ? (
        <Skeleton className="mt-4 h-6 w-40" />
      ) : (
        <p className="mt-4 text-base font-medium">
          {hasWork ? `${count} ${count === 1 ? singular : plural}` : emptyLabel}
        </p>
      )}
      {hasWork ? (
        <Button asChild variant="solid" size="sm" className="mt-4">
          <Link href={href}>
            {cta}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </Button>
      ) : null}
    </Card>
  );
}
