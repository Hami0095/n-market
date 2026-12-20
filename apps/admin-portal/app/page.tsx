"use client";

import {
  Badge,
  Card,
  LoadingRegion,
  PageTransition,
  Skeleton,
  Stagger,
  StaggerItem,
  formatRelative,
} from "@marketplace/ui";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Scale, ShieldCheck, Store } from "lucide-react";
import Link from "next/link";
import { adminApi } from "../lib/api";
import { AdminHeading } from "../components/layout/admin-shell";
import { PageBody } from "../components/layout/page-body";
import { DisputeBadge, VerificationBadge } from "../components/common/status";

/**
 * Administration overview.
 *
 * A queue, not a report. It answers "what needs a decision today" — sellers
 * awaiting verification, flagged listings, open disputes — and links straight
 * into the section that resolves each one.
 */
export default function AdminOverviewPage() {
  const sellers = useQuery({
    queryKey: ["admin", "sellers", { verification: "PENDING" }],
    queryFn: () => adminApi.listSellers({ verification: "PENDING" }),
  });
  const moderation = useQuery({
    queryKey: ["admin", "moderation", { kind: "ALL" }],
    queryFn: () => adminApi.listModerationQueue(),
  });
  const disputes = useQuery({
    queryKey: ["admin", "disputes"],
    queryFn: () => adminApi.listDisputes(),
  });

  const pendingSellers = sellers.data ?? [];
  const pendingModeration = (moderation.data ?? []).filter(
    (item) => item.status === "PENDING",
  );
  const openDisputes = (disputes.data ?? []).filter(
    (dispute) => dispute.status === "OPEN" || dispute.status === "UNDER_REVIEW",
  );

  const loading =
    sellers.isLoading || moderation.isLoading || disputes.isLoading;

  return (
    <PageTransition>
      <PageBody>
        <AdminHeading
          title="Overview"
          description="Everything waiting on a decision from the platform team."
        />

        {loading ? (
          <div className="mt-8">
            <LoadingRegion label="Loading the queues">
              <div className="grid gap-4 sm:grid-cols-3">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-28 rounded-lg" />
                ))}
              </div>
            </LoadingRegion>
          </div>
        ) : (
          <Stagger className="mt-8 grid gap-4 sm:grid-cols-3">
            <StaggerItem>
              <QueueCard
                href="/sellers"
                icon={<Store className="h-4 w-4" aria-hidden="true" />}
                label="Sellers awaiting verification"
                count={pendingSellers.length}
              />
            </StaggerItem>
            <StaggerItem>
              <QueueCard
                href="/moderation"
                icon={<ShieldCheck className="h-4 w-4" aria-hidden="true" />}
                label="Listings awaiting moderation"
                count={pendingModeration.length}
              />
            </StaggerItem>
            <StaggerItem>
              <QueueCard
                href="/disputes"
                icon={<Scale className="h-4 w-4" aria-hidden="true" />}
                label="Disputes needing a decision"
                count={openDisputes.length}
              />
            </StaggerItem>
          </Stagger>
        )}

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          <Card padding="lg">
            <h2 className="text-sm font-medium">Newest seller applications</h2>
            <ul className="mt-4 divide-y divide-neutral-200">
              {pendingSellers.slice(0, 4).map((seller) => (
                <li
                  key={seller.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/sellers?q=${encodeURIComponent(seller.username)}`}
                      className="block truncate text-sm font-medium hover:underline"
                    >
                      {seller.storeName}
                    </Link>
                    <p className="truncate text-xs text-neutral-500">
                      {seller.ownerName}
                      {seller.city ? ` · ${seller.city}` : ""} · applied{" "}
                      {formatRelative(seller.joinedAt)}
                    </p>
                  </div>
                  <VerificationBadge status={seller.verification} />
                </li>
              ))}
              {pendingSellers.length === 0 ? (
                <li className="py-3 text-sm text-neutral-500">
                  No applications are waiting.
                </li>
              ) : null}
            </ul>
          </Card>

          <Card padding="lg">
            <h2 className="text-sm font-medium">Open disputes</h2>
            <ul className="mt-4 divide-y divide-neutral-200">
              {openDisputes.slice(0, 4).map((dispute) => (
                <li
                  key={dispute.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {dispute.orderReference} · {dispute.storeName}
                    </p>
                    <p className="truncate text-xs text-neutral-500">
                      {dispute.reason}
                    </p>
                  </div>
                  <DisputeBadge status={dispute.status} />
                </li>
              ))}
              {openDisputes.length === 0 ? (
                <li className="py-3 text-sm text-neutral-500">
                  Nothing is disputed right now.
                </li>
              ) : null}
            </ul>
          </Card>
        </div>

        <Card variant="dark" padding="lg" className="mt-6">
          <Badge variant="lime" size="sm">
            Not connected
          </Badge>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-canvas/70">
            No administration endpoints exist on the API yet, so these queues
            read from clearly marked development data. Decisions made here are
            not persisted until the admin module is built.
          </p>
        </Card>
      </PageBody>
    </PageTransition>
  );
}

function QueueCard({
  href,
  icon,
  label,
  count,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  count: number;
}) {
  return (
    <Link href={href} className="block h-full">
      <Card
        interactive
        padding="lg"
        className="flex h-full flex-col justify-between"
      >
        <div className="flex items-center gap-2 text-neutral-500">
          {icon}
          <span className="text-xs">{label}</span>
        </div>
        <div className="mt-6 flex items-end justify-between">
          <span className="text-headline font-medium leading-none tracking-tight">
            {count}
          </span>
          <ArrowRight className="h-4 w-4 text-neutral-400" aria-hidden="true" />
        </div>
      </Card>
    </Link>
  );
}
