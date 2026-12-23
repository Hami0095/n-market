"use client";

import type {
  AssistanceRequest,
  AssistanceRequestStatus,
  DelegatedPermission,
} from "@marketplace/types";
import { DELEGATED_PERMISSION_LABELS } from "@marketplace/types";
import {
  Badge,
  Button,
  Card,
  CheckboxField,
  Dialog,
  DialogContent,
  DialogTrigger,
  EmptyState,
  Field,
  Input,
  Separator,
  Skeleton,
  Textarea,
  formatDateTime,
  toast,
} from "@marketplace/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { HandHelping } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AdminHeading } from "../../components/layout/admin-shell";
import { PageBody } from "../../components/layout/page-body";
import { assistanceApi } from "../../lib/api";

/**
 * Assisted setup queue.
 *
 * Sellers who have asked Trinklin to build their store. Picking one up does not
 * grant any access: an administrator asks for named permissions and a duration,
 * and the SELLER decides. Until they approve it, nothing on a seller's store can
 * be touched from here.
 */

const STATUS_LABEL: Record<
  AssistanceRequestStatus,
  { label: string; tone: "neutral" | "warning" | "success" }
> = {
  REQUESTED: { label: "New", tone: "warning" },
  ACKNOWLEDGED: { label: "Reviewing", tone: "warning" },
  AWAITING_ACCESS: { label: "Waiting on seller", tone: "warning" },
  IN_PROGRESS: { label: "In progress", tone: "warning" },
  AWAITING_SELLER_REVIEW: { label: "With the seller", tone: "success" },
  COMPLETED: { label: "Completed", tone: "success" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
};

/**
 * What an administrator may ask for.
 *
 * This is the complete set. There is no permission here for credentials,
 * payouts, settlements or customer records, because those are not delegable at
 * all — they cannot be requested even by mistake.
 */
const REQUESTABLE: DelegatedPermission[] = [
  "STORE_PROFILE_EDIT",
  "STORE_BRANDING_EDIT",
  "STORE_THEME_MANAGE",
  "STORE_HOMEPAGE_MANAGE",
  "PRODUCT_CREATE",
  "PRODUCT_EDIT",
  "PRODUCT_IMAGE_MANAGE",
  "CATALOGUE_MANAGE",
  "STORE_CONTENT_MANAGE",
];

export default function AssistancePage() {
  const queryClient = useQueryClient();

  const requests = useQuery({
    queryKey: ["assistance-queue"],
    queryFn: () => assistanceApi.listRequests(),
    retry: false,
  });

  const grants = useQuery({
    queryKey: ["admin-access-requests"],
    queryFn: () => assistanceApi.listMyAccessRequests(),
    retry: false,
  });

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: ["assistance-queue"] });
    void queryClient.invalidateQueries({ queryKey: ["admin-access-requests"] });
  }

  const setStatus = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string;
      status: AssistanceRequestStatus;
    }) => assistanceApi.setRequestStatus(id, status),
    onSuccess: () => invalidate(),
    onError: (error) =>
      toast.error("Couldn't update this request", {
        description:
          error instanceof Error ? error.message : "Nothing was changed.",
      }),
  });

  return (
    <PageBody>
      <AdminHeading
        title="Assisted setup"
        description="Sellers who asked us to build their store. Taking one on grants no access by itself — the seller decides what you may change, and for how long."
      />

      {requests.isPending ? (
        <div className="mt-8 grid gap-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : requests.isError ? (
        <Card padding="lg" className="mt-8">
          <p className="text-sm font-medium">
            We couldn&rsquo;t load the queue
          </p>
          <p className="mt-2 text-sm leading-relaxed text-neutral-600">
            {requests.error instanceof Error
              ? requests.error.message
              : "Please try again."}
          </p>
          <Button
            size="sm"
            className="mt-4"
            onClick={() => void requests.refetch()}
          >
            Try again
          </Button>
        </Card>
      ) : requests.data.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            icon={<HandHelping className="h-5 w-5" aria-hidden="true" />}
            title="Nothing waiting"
            description="When a seller asks us to set their store up, their request appears here."
          />
        </div>
      ) : (
        <div className="mt-8 grid gap-3">
          {requests.data.map((request) => {
            const grant = (grants.data ?? []).find(
              (entry) =>
                entry.sellerProfileId === request.sellerProfileId &&
                (entry.status === "REQUESTED" || entry.status === "GRANTED"),
            );
            return (
              <Card key={request.id} padding="md">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{request.sellerName}</p>
                    <p className="mt-1 text-xs text-neutral-500">
                      {request.storeName ?? "No store yet"} · asked{" "}
                      {formatDateTime(request.createdAt)}
                      {request.assignedAdminName
                        ? ` · ${request.assignedAdminName}`
                        : ""}
                    </p>
                  </div>
                  <Badge variant={STATUS_LABEL[request.status].tone} size="sm">
                    {STATUS_LABEL[request.status].label}
                  </Badge>
                </div>

                {request.note ? (
                  <p className="mt-3 rounded-md bg-neutral-50 p-3 text-sm leading-relaxed text-neutral-600">
                    {request.note}
                  </p>
                ) : null}

                <Separator className="my-4" />

                <div className="flex flex-wrap items-center gap-2">
                  {request.status === "REQUESTED" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      loading={setStatus.isPending}
                      onClick={() =>
                        setStatus.mutate({
                          id: request.id,
                          status: "ACKNOWLEDGED",
                        })
                      }
                    >
                      Take this on
                    </Button>
                  ) : null}

                  {grant?.status === "GRANTED" ? (
                    <Button size="sm" asChild>
                      <Link href={`/assistance/${request.sellerProfileId}`}>
                        Open assisted mode
                      </Link>
                    </Button>
                  ) : grant?.status === "REQUESTED" ? (
                    <span className="text-xs text-neutral-500">
                      Waiting for {request.sellerName} to approve your access
                      request.
                    </span>
                  ) : (
                    <RequestAccessDialog
                      request={request}
                      onRequested={invalidate}
                    />
                  )}

                  {request.status === "IN_PROGRESS" ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setStatus.mutate({
                          id: request.id,
                          status: "AWAITING_SELLER_REVIEW",
                        })
                      }
                    >
                      Hand back for review
                    </Button>
                  ) : null}
                </div>

                {request.sellerEmail || request.sellerPhone ? (
                  <p className="mt-3 text-xs text-neutral-500">
                    {[request.sellerEmail, request.sellerPhone]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}
    </PageBody>
  );
}

function RequestAccessDialog({
  request,
  onRequested,
}: {
  request: AssistanceRequest;
  onRequested: () => void;
}) {
  const [permissions, setPermissions] = useState<DelegatedPermission[]>([
    "STORE_BRANDING_EDIT",
    "STORE_THEME_MANAGE",
    "STORE_HOMEPAGE_MANAGE",
  ]);
  const [reason, setReason] = useState("");
  const [hours, setHours] = useState(24);

  const ask = useMutation({
    mutationFn: () =>
      assistanceApi.requestAccess({
        sellerProfileId: request.sellerProfileId,
        permissions,
        reason: reason.trim(),
        hours,
        assistanceRequestId: request.id,
      }),
    onSuccess: () => {
      onRequested();
      toast.success("Access requested", {
        description: `${request.sellerName} has been asked to approve it. You can change nothing until they do.`,
      });
    },
    onError: (error) =>
      toast.error("Couldn't request access", {
        description:
          error instanceof Error ? error.message : "Nothing was requested.",
      }),
  });

  const valid = permissions.length > 0 && reason.trim().length >= 10;

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="sm">Request access</Button>
      </DialogTrigger>
      <DialogContent
        title={`Ask ${request.sellerName} for access`}
        description="Ask for the least you need. The seller sees this list, can remove anything from it, and sets how long it lasts. Access expires on its own and they can withdraw it at any time."
      >
        <fieldset className="mt-5">
          <legend className="text-xs font-medium text-neutral-600">
            What you need to do
          </legend>
          <div className="mt-2.5 grid gap-2">
            {REQUESTABLE.map((permission) => (
              <CheckboxField
                key={permission}
                label={DELEGATED_PERMISSION_LABELS[permission]}
                checked={permissions.includes(permission)}
                onCheckedChange={(checked) =>
                  setPermissions((current) =>
                    checked
                      ? [...current, permission]
                      : current.filter((value) => value !== permission),
                  )
                }
              />
            ))}
          </div>
        </fieldset>

        <Field
          label="Why you need it"
          hint="The seller reads this. Be specific — at least a sentence."
          className="mt-4"
        >
          {(props) => (
            <Textarea
              {...props}
              rows={3}
              value={reason}
              maxLength={500}
              onChange={(event) => setReason(event.target.value)}
              placeholder="To set up your theme, brand colours and homepage, and add your first six products from the photos you sent."
            />
          )}
        </Field>

        <Field
          label="How long you need it"
          hint="Up to 72 hours. The seller can shorten this."
          className="mt-4"
        >
          {(props) => (
            <div className="flex items-center gap-2">
              <Input
                {...props}
                type="number"
                min={1}
                max={72}
                className="max-w-24"
                value={hours}
                onChange={(event) => setHours(Number(event.target.value) || 1)}
              />
              <span className="text-sm text-neutral-500">hours</span>
            </div>
          )}
        </Field>

        <div className="mt-5 flex justify-end">
          <Button
            size="sm"
            disabled={!valid}
            loading={ask.isPending}
            loadingLabel="Requesting"
            onClick={() => ask.mutate()}
          >
            Send request
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
