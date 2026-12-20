"use client";

import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogPresence,
  EmptyState,
  Label,
  PageTransition,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  formatRelative,
  toast,
} from "@marketplace/ui";
import type { ModerationItem } from "@marketplace/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { adminApi } from "../../lib/api";
import { AdminHeading } from "../../components/layout/admin-shell";
import { PageBody } from "../../components/layout/page-body";
import { ModerationBadge } from "../../components/common/status";

type Kind = "ALL" | "STORE" | "PRODUCT";

/**
 * Store and product moderation.
 *
 * Approvals and rejections are deliberately separate actions with separate
 * confirmations: rejecting takes a seller's listing down, so it asks for a
 * reason that the seller will be shown.
 */
export default function ModerationPage() {
  const [kind, setKind] = useState<Kind>("ALL");
  const [rejecting, setRejecting] = useState<ModerationItem | null>(null);
  const queryClient = useQueryClient();

  const queue = useQuery({
    queryKey: ["admin", "moderation", { kind }],
    queryFn: () => adminApi.listModerationQueue({ kind }),
  });

  const approve = useMutation({
    mutationFn: (id: string) => adminApi.decideModeration(id, "APPROVED"),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "moderation"] });
      toast.success("Listing approved");
    },
    onError: (error) =>
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not approve the listing",
      ),
  });

  const items = (queue.data ?? []).filter((item) => item.status === "PENDING");
  const counts = {
    ALL: items.length,
    STORE: items.filter((item) => item.kind === "STORE").length,
    PRODUCT: items.filter((item) => item.kind === "PRODUCT").length,
  };

  return (
    <PageTransition>
      <PageBody>
        <AdminHeading
          title="Moderation"
          description="Storefronts and products submitted for review, plus anything flagged automatically or reported by customers."
        />

        <Tabs
          value={kind}
          onValueChange={(value) => setKind(value as Kind)}
          className="mt-6"
        >
          <TabsList>
            <TabsTrigger value="ALL" count={counts.ALL}>
              Everything
            </TabsTrigger>
            <TabsTrigger value="STORE" count={counts.STORE}>
              Storefronts
            </TabsTrigger>
            <TabsTrigger value="PRODUCT" count={counts.PRODUCT}>
              Products
            </TabsTrigger>
          </TabsList>

          <TabsContent value={kind} className="mt-6">
            {queue.isLoading ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-24 rounded-lg" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <EmptyState
                icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
                title="The moderation queue is clear"
                description="Nothing is waiting for review. New submissions and anything a customer reports will appear here."
              />
            ) : (
              <ul className="space-y-2">
                <AnimatePresence initial={false}>
                  {items.map((item) => (
                    <motion.li
                      key={item.id}
                      layout
                      exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                      transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
                    >
                      <Card
                        padding="md"
                        className="flex flex-wrap items-start gap-4 sm:flex-nowrap"
                      >
                        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-md bg-neutral-100">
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
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-medium">
                              {item.title}
                            </p>
                            <Badge variant="outline" size="sm">
                              {item.kind === "STORE" ? "Storefront" : "Product"}
                            </Badge>
                            <ModerationBadge status={item.status} />
                          </div>
                          <p className="mt-0.5 text-xs text-neutral-500">
                            {item.storeName} · @{item.storeUsername} · submitted{" "}
                            {formatRelative(item.submittedAt)}
                          </p>
                          {item.flagReason ? (
                            <p className="mt-2 flex items-start gap-1.5 rounded-md bg-warning-soft px-2.5 py-2 text-xs text-warning">
                              <AlertTriangle
                                className="mt-px h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              {item.flagReason}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            loading={
                              approve.isPending && approve.variables === item.id
                            }
                            onClick={() => approve.mutate(item.id)}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setRejecting(item)}
                          >
                            Reject
                          </Button>
                        </div>
                      </Card>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            )}
          </TabsContent>
        </Tabs>

        <RejectDialog item={rejecting} onClose={() => setRejecting(null)} />
      </PageBody>
    </PageTransition>
  );
}

function RejectDialog({
  item,
  onClose,
}: {
  item: ModerationItem | null;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const queryClient = useQueryClient();

  const reject = useMutation({
    mutationFn: (id: string) =>
      adminApi.decideModeration(id, "REJECTED", reason),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "moderation"] });
      toast.success("Listing rejected");
      setReason("");
      onClose();
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Could not reject the listing",
      ),
  });

  const tooShort = reason.trim().length < 10;

  return (
    <Dialog open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogPresence open={item !== null}>
        <DialogContent
          title="Reject this listing"
          description="The seller is shown this reason, so write something they can act on."
          size="md"
        >
          <div className="space-y-4">
            <div>
              <Label htmlFor="reject-reason">Reason</Label>
              <Textarea
                id="reject-reason"
                rows={4}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="e.g. The product images show branded goods the store is not authorised to sell."
                className="mt-1.5"
              />
              <p className="mt-1.5 text-xs text-neutral-500">
                At least 10 characters.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={tooShort}
                loading={reject.isPending}
                onClick={() => item && reject.mutate(item.id)}
              >
                Reject listing
              </Button>
            </div>
          </div>
        </DialogContent>
      </DialogPresence>
    </Dialog>
  );
}
