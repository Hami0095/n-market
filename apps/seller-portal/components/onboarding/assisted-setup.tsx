"use client";

import type { AssistanceRequest } from "@marketplace/types";
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogTrigger,
  Field,
  Separator,
  Textarea,
  formatDateTime,
  toast,
} from "@marketplace/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Headphones } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { storefrontApi } from "../../lib/api";

/**
 * Admin-assisted setup, from the seller's side.
 *
 * The seller asks; our team reviews; the seller is then asked, separately, to
 * allow specific changes for a limited time; the team configures; the seller
 * reviews and publishes. Each of those is a real step on the server — nothing
 * here moves the request along on its own.
 */

const STATUS: Record<
  AssistanceRequest["status"],
  { label: string; tone: "neutral" | "warning" | "success"; note: string }
> = {
  REQUESTED: {
    label: "Sent",
    tone: "warning",
    note: "We have your request. Someone from our team will pick it up.",
  },
  ACKNOWLEDGED: {
    label: "Being reviewed",
    tone: "warning",
    note: "Our team has seen your request and is looking at your store.",
  },
  AWAITING_ACCESS: {
    label: "Needs your approval",
    tone: "warning",
    note: "Our team has asked to make specific changes for you. Review and approve what they can do in Account access.",
  },
  IN_PROGRESS: {
    label: "Being set up",
    tone: "warning",
    note: "Our team is configuring your store. You can watch every change they make in Account access.",
  },
  AWAITING_SELLER_REVIEW: {
    label: "Ready for you to check",
    tone: "success",
    note: "Your store is set up. Have a look, then approve it — publishing is yours to do.",
  },
  COMPLETED: {
    label: "Finished",
    tone: "success",
    note: "You approved this setup.",
  },
  CANCELLED: {
    label: "Cancelled",
    tone: "neutral",
    note: "This request was cancelled. You can ask again whenever you like.",
  },
};

const OPEN_STATUSES: AssistanceRequest["status"][] = [
  "REQUESTED",
  "ACKNOWLEDGED",
  "AWAITING_ACCESS",
  "IN_PROGRESS",
  "AWAITING_SELLER_REVIEW",
];

export function AssistedSetup() {
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");

  const requests = useQuery({
    queryKey: ["assistance-requests"],
    queryFn: () => storefrontApi.myAssistanceRequests(),
    retry: false,
  });

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: ["assistance-requests"] });
  }

  const ask = useMutation({
    mutationFn: () => storefrontApi.requestAssistance(note.trim() || undefined),
    onSuccess: () => {
      setNote("");
      invalidate();
      toast.success("Request sent", {
        description:
          "Our team will get in touch. Nothing changes until you approve it.",
      });
    },
    onError: (error) =>
      toast.error("Couldn't send your request", {
        description:
          error instanceof Error ? error.message : "Please try again.",
      }),
  });

  const cancel = useMutation({
    mutationFn: (id: string) => storefrontApi.cancelAssistance(id),
    onSuccess: () => {
      invalidate();
      toast.success("Request cancelled");
    },
  });

  const approve = useMutation({
    mutationFn: (id: string) => storefrontApi.approveAssistedSetup(id),
    onSuccess: () => {
      invalidate();
      toast.success("Setup approved", {
        description: "Publish your storefront whenever you are ready.",
      });
    },
    onError: (error) =>
      toast.error("Couldn't approve this setup", {
        description:
          error instanceof Error ? error.message : "Nothing was changed.",
      }),
  });

  const open = (requests.data ?? []).find((request) =>
    OPEN_STATUSES.includes(request.status),
  );

  return (
    <Card padding="lg">
      <div className="flex items-start gap-3.5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-neutral-100 text-neutral-600">
          <Headphones className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-medium">
            Let us set up your store for you
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-neutral-600">
            Short on time? Our team at N-Market can build your storefront with
            you — theme, colours, homepage and your first products. You stay the
            owner throughout: we ask your permission for each thing we need to
            change, that permission runs out on its own, and only you can put
            your store live.
          </p>
        </div>
      </div>

      <Separator className="my-5" />

      {requests.isPending ? (
        <p className="text-sm text-neutral-500">Loading…</p>
      ) : open ? (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">Your request</p>
            <Badge variant={STATUS[open.status].tone} size="sm">
              {STATUS[open.status].label}
            </Badge>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-neutral-600">
            {STATUS[open.status].note}
          </p>
          <p className="mt-1.5 text-xs text-neutral-500">
            Sent {formatDateTime(open.createdAt)}
            {open.assignedAdminName ? ` · ${open.assignedAdminName}` : ""}
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            {open.status === "AWAITING_ACCESS" ||
            open.status === "IN_PROGRESS" ? (
              <Button size="sm" variant="outline" asChild>
                <Link href="/settings/access">Review what they can do</Link>
              </Button>
            ) : null}

            {open.status === "AWAITING_SELLER_REVIEW" ? (
              <>
                <Button size="sm" variant="outline" asChild>
                  <Link href="/settings/brand">Look at what they built</Link>
                </Button>
                <Dialog>
                  <DialogTrigger asChild>
                    <Button size="sm">Approve the setup</Button>
                  </DialogTrigger>
                  <DialogContent
                    title="Approve this setup?"
                    description="This confirms you are happy with what our team configured and closes the request. Your storefront still only goes live when you publish it yourself."
                  >
                    <div className="mt-5 flex justify-end">
                      <Button
                        size="sm"
                        loading={approve.isPending}
                        loadingLabel="Approving"
                        onClick={() => approve.mutate(open.id)}
                      >
                        Approve
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </>
            ) : null}

            <Dialog>
              <DialogTrigger asChild>
                <Button size="sm" variant="ghost">
                  Cancel request
                </Button>
              </DialogTrigger>
              <DialogContent
                title="Cancel this request?"
                description="Our team stops work on your store. Anything already configured stays, and any access you granted can still be withdrawn from Account access."
              >
                <div className="mt-5 flex justify-end">
                  <Button
                    size="sm"
                    variant="danger"
                    loading={cancel.isPending}
                    loadingLabel="Cancelling"
                    onClick={() => cancel.mutate(open.id)}
                  >
                    Cancel request
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      ) : (
        <div>
          <Field
            label="Anything we should know?"
            optional
            hint="What you sell, the look you want, anything you have already prepared."
          >
            {(props) => (
              <Textarea
                {...props}
                rows={3}
                value={note}
                maxLength={1000}
                onChange={(event) => setNote(event.target.value)}
                placeholder="I sell hand-block printed lawn. I'd like something simple and premium, and I have photos ready."
              />
            )}
          </Field>
          <Button
            className="mt-4"
            loading={ask.isPending}
            loadingLabel="Sending"
            onClick={() => ask.mutate()}
          >
            Ask us to set it up
          </Button>
          <p className="mt-3 text-xs leading-relaxed text-neutral-500">
            Asking costs you nothing and grants nothing. We will come back to
            you with exactly what we need permission to change.
          </p>
        </div>
      )}
    </Card>
  );
}
