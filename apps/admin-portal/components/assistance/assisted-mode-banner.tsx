"use client";

import type { DelegatedAccessGrant } from "@marketplace/types";
import { DELEGATED_PERMISSION_LABELS } from "@marketplace/types";
import { Button, formatDateTime } from "@marketplace/ui";
import { ShieldAlert } from "lucide-react";
import Link from "next/link";

/**
 * Assisted-mode banner.
 *
 * Shown on every screen where an administrator is acting on a seller's behalf,
 * and deliberately impossible to dismiss: anyone looking at the screen should
 * be able to tell at a glance whose store this is, what was permitted, and
 * when that permission runs out.
 *
 * It states what assisted mode is NOT, as well as what it is. An administrator
 * never signs in as the seller and never sees credentials, payouts,
 * settlements or customer records, so the banner says so rather than leaving
 * the boundary to be assumed.
 */
export function AssistedModeBanner({
  grant,
  onExit,
}: {
  grant: DelegatedAccessGrant;
  onExit?: () => void;
}) {
  return (
    <div
      role="status"
      className="sticky top-0 z-40 border-b border-warning/30 bg-warning-soft"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-start gap-3 px-4 py-2.5 sm:px-6 lg:px-10">
        <ShieldAlert
          className="mt-0.5 h-4 w-4 shrink-0 text-warning"
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1 text-xs leading-relaxed">
          <p className="font-medium">
            You are working on {grant.sellerName}&rsquo;s store
            {grant.storeName ? ` (${grant.storeName})` : ""} with their
            permission.
          </p>
          <p className="mt-1 text-neutral-700">
            Allowed until{" "}
            {grant.expiresAt ? formatDateTime(grant.expiresAt) : "—"}. Every
            change is recorded against your name. You cannot publish their
            storefront, and you have no access to their password, payouts,
            settlements or customers.
          </p>
          <p className="mt-1 text-neutral-600">
            {grant.grantedPermissions
              .map((permission) => DELEGATED_PERMISSION_LABELS[permission])
              .join(" · ")}
          </p>
        </div>
        {onExit ? (
          <Button size="sm" variant="outline" onClick={onExit}>
            Leave assisted mode
          </Button>
        ) : (
          <Button size="sm" variant="outline" asChild>
            <Link href="/assistance">Leave assisted mode</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
