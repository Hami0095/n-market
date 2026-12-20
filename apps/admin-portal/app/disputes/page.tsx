"use client";

import {
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogPresence,
  EmptyState,
  Label,
  PageTransition,
  RadioCard,
  RadioGroup,
  Skeleton,
  Textarea,
  formatDate,
  formatMoney,
  toast,
} from "@marketplace/ui";
import type { Dispute } from "@marketplace/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Scale } from "lucide-react";
import { useState } from "react";
import { adminApi } from "../../lib/api";
import { AdminHeading } from "../../components/layout/admin-shell";
import { PageBody } from "../../components/layout/page-body";
import { DisputeBadge } from "../../components/common/status";

type Outcome = "REFUND_CUSTOMER" | "REJECT_CLAIM";

export default function DisputesPage() {
  const [resolving, setResolving] = useState<Dispute | null>(null);
  const disputes = useQuery({
    queryKey: ["admin", "disputes"],
    queryFn: () => adminApi.listDisputes(),
  });

  const rows = disputes.data ?? [];

  return (
    <PageTransition>
      <PageBody>
        <AdminHeading
          title="Disputes & refunds"
          description="Claims raised by customers against an order. A refund decision here is financial: it changes what the seller is settled."
        />

        {disputes.isLoading ? (
          <div className="mt-6 space-y-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-24 rounded-lg" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            className="mt-10"
            icon={<Scale className="h-5 w-5" aria-hidden="true" />}
            title="No disputes have been raised"
            description="When a customer disputes an order, it appears here with the order reference and the amount in question."
          />
        ) : (
          <ul className="mt-6 space-y-2">
            {rows.map((dispute) => {
              const open =
                dispute.status === "OPEN" || dispute.status === "UNDER_REVIEW";
              return (
                <li key={dispute.id}>
                  <Card
                    padding="md"
                    className="flex flex-wrap items-start gap-4 sm:flex-nowrap"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-mono text-sm">
                          {dispute.orderReference}
                        </p>
                        <DisputeBadge status={dispute.status} />
                      </div>
                      <p className="mt-1 text-sm">{dispute.reason}</p>
                      <p className="mt-0.5 text-xs text-neutral-500">
                        {dispute.customerName} vs {dispute.storeName} · opened{" "}
                        {formatDate(dispute.openedAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <p className="text-sm font-medium">
                        {formatMoney(dispute.amount)}
                      </p>
                      {open ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setResolving(dispute)}
                        >
                          Resolve
                        </Button>
                      ) : null}
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}

        <ResolveDialog dispute={resolving} onClose={() => setResolving(null)} />
      </PageBody>
    </PageTransition>
  );
}

function ResolveDialog({
  dispute,
  onClose,
}: {
  dispute: Dispute | null;
  onClose: () => void;
}) {
  const [outcome, setOutcome] = useState<Outcome>("REFUND_CUSTOMER");
  const [note, setNote] = useState("");
  const queryClient = useQueryClient();

  const resolve = useMutation({
    mutationFn: (id: string) => adminApi.resolveDispute(id, outcome, note),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "disputes"] });
      toast.success("Dispute resolved");
      setNote("");
      onClose();
    },
    onError: (error) =>
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not resolve the dispute",
      ),
  });

  return (
    <Dialog open={dispute !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogPresence open={dispute !== null}>
        <DialogContent
          title="Resolve dispute"
          description={
            dispute
              ? `${dispute.orderReference} · ${formatMoney(dispute.amount)} in question`
              : undefined
          }
          size="md"
        >
          <div className="space-y-5">
            <RadioGroup
              value={outcome}
              onValueChange={(value) => setOutcome(value as Outcome)}
              className="grid gap-2"
            >
              <RadioCard
                value="REFUND_CUSTOMER"
                label="Refund the customer"
                description="The refund is issued by the payment provider and deducted from the seller's settlement."
              />
              <RadioCard
                value="REJECT_CLAIM"
                label="Reject the claim"
                description="The order stands. The customer is told why."
              />
            </RadioGroup>

            <div>
              <Label htmlFor="resolution-note">Decision note</Label>
              <Textarea
                id="resolution-note"
                rows={3}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="What the evidence showed and why this is the outcome."
                className="mt-1.5"
              />
            </div>

            <p className="text-xs leading-relaxed text-neutral-500">
              A refund is only real once the payment provider confirms it to our
              server. Nothing here confirms money has moved.
            </p>

            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button
                loading={resolve.isPending}
                disabled={note.trim().length < 10}
                onClick={() => dispute && resolve.mutate(dispute.id)}
              >
                Record decision
              </Button>
            </div>
          </div>
        </DialogContent>
      </DialogPresence>
    </Dialog>
  );
}
