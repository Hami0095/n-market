"use client";

import type {
  DelegatedAccessGrant,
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
  formatDateTime,
  toast,
} from "@marketplace/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { storefrontApi } from "../../lib/api";

/**
 * Delegated access, from the seller's side.
 *
 * This screen exists so a seller can see, narrow, time-limit and withdraw
 * anything an administrator has asked to do on their behalf. A request grants
 * nothing until the seller approves it here.
 *
 * Approval can only narrow what was asked for — unticking a permission removes
 * it, and there is no control here that could add one. The server enforces the
 * same rule, so this screen is a convenience, not the protection itself.
 */
export function AccessGrants() {
  const queryClient = useQueryClient();

  const grants = useQuery({
    queryKey: ["access-grants"],
    queryFn: () => storefrontApi.myAccessGrants(),
    retry: false,
  });

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: ["access-grants"] });
  }

  const decline = useMutation({
    mutationFn: (id: string) => storefrontApi.declineAccess(id),
    onSuccess: () => {
      invalidate();
      toast.success("Request declined", {
        description: "No access was granted.",
      });
    },
  });

  const revoke = useMutation({
    mutationFn: (id: string) => storefrontApi.revokeAccess(id),
    onSuccess: () => {
      invalidate();
      toast.success("Access withdrawn", {
        description: "The administrator can no longer make changes.",
      });
    },
  });

  if (grants.isPending) {
    return <p className="text-sm text-neutral-500">Loading…</p>;
  }

  if (grants.isError) {
    return (
      <Card padding="lg">
        <p className="text-sm font-medium">
          We couldn&rsquo;t load your access requests
        </p>
        <p className="mt-2 text-sm leading-relaxed text-neutral-600">
          {grants.error instanceof Error
            ? grants.error.message
            : "Please try again."}
        </p>
        <Button
          size="sm"
          className="mt-4"
          onClick={() => void grants.refetch()}
        >
          Try again
        </Button>
      </Card>
    );
  }

  const pending = grants.data.filter((grant) => grant.status === "REQUESTED");
  const active = grants.data.filter((grant) => grant.status === "GRANTED");
  const past = grants.data.filter(
    (grant) => grant.status !== "REQUESTED" && grant.status !== "GRANTED",
  );

  if (grants.data.length === 0) {
    return (
      <EmptyState
        icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
        title="Nobody has asked for access"
        description="If you ask us to set your store up for you, the request to make changes on your behalf will appear here for you to approve first."
      />
    );
  }

  return (
    <div className="grid gap-6">
      {pending.length > 0 ? (
        <section>
          <h2 className="text-sm font-medium">Waiting for your decision</h2>
          <div className="mt-3 grid gap-3">
            {pending.map((grant) => (
              <PendingGrant
                key={grant.id}
                grant={grant}
                onApproved={invalidate}
                onDecline={() => decline.mutate(grant.id)}
                declining={decline.isPending}
              />
            ))}
          </div>
        </section>
      ) : null}

      {active.length > 0 ? (
        <section>
          <h2 className="text-sm font-medium">Currently allowed</h2>
          <div className="mt-3 grid gap-3">
            {active.map((grant) => (
              <ActiveGrant
                key={grant.id}
                grant={grant}
                onRevoke={() => revoke.mutate(grant.id)}
                revoking={revoke.isPending}
              />
            ))}
          </div>
        </section>
      ) : null}

      {past.length > 0 ? (
        <section>
          <h2 className="text-sm font-medium">Finished</h2>
          <ul className="mt-3 divide-y divide-neutral-200 rounded-lg border border-neutral-200">
            {past.map((grant) => (
              <li
                key={grant.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3 text-sm"
              >
                <span>{grant.adminName}</span>
                <span className="flex items-center gap-2 text-xs text-neutral-500">
                  {formatDateTime(
                    grant.revokedAt ?? grant.expiresAt ?? grant.createdAt,
                  )}
                  <Badge variant="neutral" size="sm">
                    {STATUS_LABEL[grant.status]}
                  </Badge>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

const STATUS_LABEL: Record<DelegatedAccessGrant["status"], string> = {
  REQUESTED: "Waiting for you",
  GRANTED: "Allowed",
  DECLINED: "Declined",
  REVOKED: "Withdrawn",
  EXPIRED: "Expired",
};

function PendingGrant({
  grant,
  onApproved,
  onDecline,
  declining,
}: {
  grant: DelegatedAccessGrant;
  onApproved: () => void;
  onDecline: () => void;
  declining: boolean;
}) {
  const [chosen, setChosen] = useState<DelegatedPermission[]>(
    grant.requestedPermissions,
  );
  const [hours, setHours] = useState(24);

  const approve = useMutation({
    mutationFn: () =>
      storefrontApi.approveAccess(grant.id, {
        permissions: chosen,
        hours,
      }),
    onSuccess: () => {
      onApproved();
      toast.success("Access allowed", {
        description: `${grant.adminName} can now make the changes you ticked, until it expires.`,
      });
    },
    onError: (error) =>
      toast.error("Couldn't allow access", {
        description:
          error instanceof Error ? error.message : "Nothing was granted.",
      }),
  });

  return (
    <Card padding="md">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium">
            {grant.adminName} would like to set up your store
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            Asked {formatDateTime(grant.createdAt)}
          </p>
        </div>
        <Badge variant="warning" size="sm">
          Needs your approval
        </Badge>
      </div>

      {grant.reason ? (
        <p className="mt-3 rounded-md bg-neutral-50 p-3 text-sm leading-relaxed text-neutral-600">
          {grant.reason}
        </p>
      ) : null}

      <Separator className="my-4" />

      <fieldset>
        <legend className="text-xs font-medium text-neutral-600">
          What they are asking to do
        </legend>
        <div className="mt-2.5 grid gap-2">
          {grant.requestedPermissions.map((permission) => (
            <CheckboxField
              key={permission}
              label={DELEGATED_PERMISSION_LABELS[permission]}
              checked={chosen.includes(permission)}
              onCheckedChange={(checked) =>
                setChosen((current) =>
                  checked
                    ? [...current, permission]
                    : current.filter((value) => value !== permission),
                )
              }
            />
          ))}
        </div>
        <p className="mt-2.5 text-xs leading-relaxed text-neutral-500">
          Untick anything you would rather do yourself. They can never see your
          password, your payouts, your settlements or your customers&rsquo;
          details — those cannot be shared at all.
        </p>
      </fieldset>

      <Field
        label="How long this lasts"
        hint="Access ends automatically. You can withdraw it sooner at any time."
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

      <div className="mt-5 flex flex-wrap gap-2">
        <Dialog>
          <DialogTrigger asChild>
            <Button size="sm" disabled={chosen.length === 0}>
              Allow
            </Button>
          </DialogTrigger>
          <DialogContent
            title="Allow these changes?"
            description={`${grant.adminName} will be able to make the ${chosen.length} change${chosen.length === 1 ? "" : "s"} you ticked for the next ${hours} hour${hours === 1 ? "" : "s"}. You stay the owner of your store, every change is recorded under their name, and only you can publish it.`}
          >
            <div className="mt-5 flex justify-end">
              <Button
                size="sm"
                loading={approve.isPending}
                loadingLabel="Allowing"
                onClick={() => approve.mutate()}
              >
                Allow
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog>
          <DialogTrigger asChild>
            <Button size="sm" variant="ghost">
              Decline
            </Button>
          </DialogTrigger>
          <DialogContent
            title="Decline this request?"
            description="No access is granted and nothing changes. They can ask again later."
          >
            <div className="mt-5 flex justify-end">
              <Button
                size="sm"
                variant="danger"
                loading={declining}
                loadingLabel="Declining"
                onClick={onDecline}
              >
                Decline
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </Card>
  );
}

function ActiveGrant({
  grant,
  onRevoke,
  revoking,
}: {
  grant: DelegatedAccessGrant;
  onRevoke: () => void;
  revoking: boolean;
}) {
  const activity = useQuery({
    queryKey: ["access-activity", grant.id],
    queryFn: () => storefrontApi.accessActivity(grant.id),
    retry: false,
  });

  return (
    <Card padding="md">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium">{grant.adminName}</p>
          <p className="mt-1 text-xs text-neutral-500">
            {grant.expiresAt
              ? `Ends ${formatDateTime(grant.expiresAt)}`
              : "No expiry recorded"}
          </p>
        </div>
        <Badge variant="success" size="sm">
          Allowed
        </Badge>
      </div>

      <ul className="mt-3 grid gap-1 text-xs text-neutral-600">
        {grant.grantedPermissions.map((permission) => (
          <li key={permission}>· {DELEGATED_PERMISSION_LABELS[permission]}</li>
        ))}
      </ul>

      <Separator className="my-4" />

      <div>
        <p className="text-xs font-medium text-neutral-600">
          What they have done
        </p>
        {activity.isPending ? (
          <p className="mt-1.5 text-xs text-neutral-500">Loading…</p>
        ) : activity.data && activity.data.length > 0 ? (
          <ul className="mt-1.5 grid gap-1 text-xs text-neutral-600">
            {activity.data.map((entry) => (
              <li key={entry.id}>
                {formatDateTime(entry.createdAt)} — {entry.action} by{" "}
                {entry.adminName}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1.5 text-xs text-neutral-500">
            Nothing yet. Every change they make will be listed here under their
            name.
          </p>
        )}
      </div>

      <Dialog>
        <DialogTrigger asChild>
          <Button size="sm" variant="outline" className="mt-4">
            Withdraw access
          </Button>
        </DialogTrigger>
        <DialogContent
          title="Withdraw access now?"
          description="They lose the ability to make any further changes immediately. Anything they already changed stays as it is — you can edit or undo it yourself."
        >
          <div className="mt-5 flex justify-end">
            <Button
              size="sm"
              variant="danger"
              loading={revoking}
              loadingLabel="Withdrawing"
              onClick={onRevoke}
            >
              Withdraw
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
