"use client";

import {
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogPresence,
  EmptyState,
  Input,
  Label,
  PageTransition,
  Skeleton,
  Textarea,
  formatDate,
  formatPhone,
  initialsFrom,
  toast,
} from "@marketplace/ui";
import type { AdminSeller, SellerVerificationStatus } from "@marketplace/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Store } from "lucide-react";
import { useState } from "react";
import { adminApi } from "../../lib/api";
import { AdminHeading } from "../../components/layout/admin-shell";
import { PageBody } from "../../components/layout/page-body";
import { VerificationBadge } from "../../components/common/status";
import { config } from "../../lib/config";

const FILTERS: Array<{
  value: SellerVerificationStatus | "ALL";
  label: string;
}> = [
  { value: "ALL", label: "All" },
  { value: "PENDING", label: "Awaiting review" },
  { value: "VERIFIED", label: "Verified" },
  { value: "SUSPENDED", label: "Suspended" },
  { value: "REJECTED", label: "Rejected" },
];

export default function SellersPage() {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<SellerVerificationStatus | "ALL">("ALL");
  const [reviewing, setReviewing] = useState<AdminSeller | null>(null);

  const sellers = useQuery({
    queryKey: ["admin", "sellers", { q, verification: filter }],
    queryFn: () => adminApi.listSellers({ q, verification: filter }),
  });

  const rows = sellers.data ?? [];

  return (
    <PageTransition>
      <PageBody>
        <AdminHeading
          title="Sellers"
          description="Every seller on the platform, and the applications waiting to be verified."
        />

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Search by store, owner or email"
            aria-label="Search sellers"
            leading={<Search className="h-4 w-4" aria-hidden="true" />}
            className="w-full sm:w-80"
          />
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setFilter(option.value)}
                aria-pressed={filter === option.value}
                className={
                  filter === option.value
                    ? "rounded-md bg-ink px-3 py-1.5 text-xs font-medium text-canvas"
                    : "rounded-md border border-neutral-300 px-3 py-1.5 text-xs text-neutral-600 transition-colors duration-150 hover:border-neutral-400"
                }
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {sellers.isLoading ? (
          <div className="mt-6 space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-20 rounded-lg" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            className="mt-10"
            icon={<Store className="h-5 w-5" aria-hidden="true" />}
            title="No sellers match this view"
            description="Nobody matches the current search and filter. Clear them to see the full list of sellers."
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setQ("");
                  setFilter("ALL");
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <ul className="mt-6 space-y-2">
            {rows.map((seller) => (
              <li key={seller.id}>
                <Card
                  padding="md"
                  className="flex flex-wrap items-center gap-4 sm:flex-nowrap"
                >
                  <Avatar size="md" shape="squircle">
                    <AvatarFallback>
                      {initialsFrom(seller.storeName)}
                    </AvatarFallback>
                  </Avatar>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium">
                        {seller.storeName}
                      </p>
                      <VerificationBadge status={seller.verification} />
                      {seller.instagramUsername ? null : (
                        <Badge variant="outline" size="sm">
                          No Instagram
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-neutral-500">
                      {seller.ownerName} · {seller.email} ·{" "}
                      {formatPhone(seller.phone)}
                    </p>
                    <p className="mt-0.5 text-xs text-neutral-400">
                      {seller.productCount} products · {seller.orderCount}{" "}
                      orders · joined {formatDate(seller.joinedAt)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" asChild>
                      <a
                        href={config.storefrontUrl(seller.username)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        View store
                      </a>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setReviewing(seller)}
                    >
                      Review
                    </Button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}

        <ReviewDialog seller={reviewing} onClose={() => setReviewing(null)} />
      </PageBody>
    </PageTransition>
  );
}

function ReviewDialog({
  seller,
  onClose,
}: {
  seller: AdminSeller | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");

  const decide = useMutation({
    mutationFn: ({
      id,
      verification,
    }: {
      id: string;
      verification: SellerVerificationStatus;
    }) => adminApi.setSellerVerification(id, verification, note || undefined),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "sellers"] });
      toast.success("Verification updated");
      setNote("");
      onClose();
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not update verification",
      );
    },
  });

  return (
    <Dialog open={seller !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogPresence open={seller !== null}>
        <DialogContent
          title={seller ? `Review ${seller.storeName}` : "Review seller"}
          description="Verification controls whether this store can be published and take orders."
          size="md"
        >
          {seller ? (
            <div className="space-y-5">
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <Detail label="Owner" value={seller.ownerName} />
                <Detail label="Handle" value={`@${seller.username}`} />
                <Detail label="Email" value={seller.email} />
                <Detail label="Phone" value={formatPhone(seller.phone)} />
                <Detail label="City" value={seller.city ?? "Not provided"} />
                <Detail
                  label="Instagram"
                  value={
                    seller.instagramUsername
                      ? `@${seller.instagramUsername}`
                      : "Not connected"
                  }
                />
              </dl>

              <div>
                <Label htmlFor="verification-note">
                  Note for the audit log (optional)
                </Label>
                <Textarea
                  id="verification-note"
                  rows={3}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Why this decision was made."
                  className="mt-1.5"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  loading={decide.isPending}
                  onClick={() =>
                    decide.mutate({ id: seller.id, verification: "VERIFIED" })
                  }
                >
                  Verify seller
                </Button>
                <Button
                  variant="outline"
                  disabled={decide.isPending}
                  onClick={() =>
                    decide.mutate({ id: seller.id, verification: "SUSPENDED" })
                  }
                >
                  Suspend
                </Button>
                <Button
                  variant="danger"
                  disabled={decide.isPending}
                  onClick={() =>
                    decide.mutate({ id: seller.id, verification: "REJECTED" })
                  }
                >
                  Reject
                </Button>
              </div>

              <p className="text-xs leading-relaxed text-neutral-500">
                Suspending a seller must unpublish their storefront server-side.
                The admin endpoints that do this are not built yet, so these
                buttons will report an error rather than silently succeed.
              </p>
            </div>
          ) : null}
        </DialogContent>
      </DialogPresence>
    </Dialog>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-neutral-500">{label}</dt>
      <dd className="mt-0.5 break-words">{value}</dd>
    </div>
  );
}
