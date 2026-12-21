"use client";

import {
  Badge,
  Button,
  Skeleton,
  cn,
  formatPhone,
  pluralize,
} from "@marketplace/ui";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Heart, MapPin, Package, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { accountApi } from "../../lib/api";
import { useWishlist } from "../../lib/state/wishlist";
import { SectionPanel } from "./section";

/**
 * Account overview.
 *
 * Only facts we actually hold: verified contacts, the default delivery
 * address, and the size of the local wishlist. No invented statistics.
 */
export function OverviewSection() {
  const wishlist = useWishlist();

  const contacts = useQuery({
    queryKey: ["account", "contacts"],
    queryFn: accountApi.listContacts,
  });
  const addresses = useQuery({
    queryKey: ["account", "addresses"],
    queryFn: accountApi.listAddresses,
  });

  const verified = (contacts.data ?? []).filter(
    (contact) => contact.verifiedAt,
  );
  const unverified = (contacts.data ?? []).filter(
    (contact) => !contact.verifiedAt,
  );
  const defaultAddress =
    (addresses.data ?? []).find((address) => address.isDefault) ??
    (addresses.data ?? [])[0];
  const loading = contacts.isLoading || addresses.isLoading;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <ShortcutTile
          href="/account/orders"
          icon={<Package className="h-4 w-4" aria-hidden="true" />}
          label="My orders"
          detail="Track and review"
        />
        <ShortcutTile
          href="/account/wishlist"
          icon={<Heart className="h-4 w-4" aria-hidden="true" />}
          label="Wishlist"
          detail={
            wishlist.ready
              ? `${pluralize(wishlist.productIds.length, "item")} saved`
              : "Saved items"
          }
        />
        <ShortcutTile
          href="/account?section=addresses"
          icon={<MapPin className="h-4 w-4" aria-hidden="true" />}
          label="Addresses"
          detail={
            loading
              ? "Loading"
              : pluralize((addresses.data ?? []).length, "address", "addresses")
          }
        />
      </div>

      <SectionPanel
        title="Contact details"
        description="How we reach you about an order."
        actions={
          <Button variant="ghost" size="sm" asChild>
            <Link href="/account?section=contacts">Manage</Link>
          </Button>
        }
      >
        {loading ? (
          <Skeleton className="h-10 w-full rounded-md" />
        ) : (
          <div className="space-y-3">
            {verified.length > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {verified.map((contact) => (
                  <li key={contact.id}>
                    <Badge variant="outline" size="sm">
                      <ShieldCheck
                        className="h-3 w-3 text-success"
                        aria-hidden="true"
                      />
                      {contact.type === "PHONE"
                        ? formatPhone(contact.value)
                        : contact.value}
                    </Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-neutral-500">
                Nothing is verified yet.
              </p>
            )}

            {unverified.length > 0 ? (
              <p className="text-xs text-warning">
                {pluralize(unverified.length, "contact")} still{" "}
                {unverified.length === 1 ? "needs" : "need"} verifying.
              </p>
            ) : null}
          </div>
        )}
      </SectionPanel>

      <SectionPanel
        title="Default delivery address"
        description="Pre-filled at checkout."
        actions={
          <Button variant="ghost" size="sm" asChild>
            <Link href="/account?section=addresses">Manage</Link>
          </Button>
        }
      >
        {loading ? (
          <Skeleton className="h-16 w-64 rounded-md" />
        ) : defaultAddress ? (
          <address className="text-sm not-italic leading-relaxed text-neutral-600">
            <span className="text-ink">
              {defaultAddress.fullName ?? defaultAddress.label ?? "Address"}
            </span>
            <br />
            {defaultAddress.line1}
            {defaultAddress.line2 ? `, ${defaultAddress.line2}` : ""}
            <br />
            {defaultAddress.city}, {defaultAddress.province}{" "}
            {defaultAddress.postalCode}
          </address>
        ) : (
          <p className="text-sm text-neutral-500">
            No address saved yet. Adding one makes checkout a step shorter.
          </p>
        )}
      </SectionPanel>
    </div>
  );
}

function ShortcutTile({
  href,
  icon,
  label,
  detail,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  detail: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group flex items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-surface px-4 py-3.5",
        "transition-colors duration-150 hover:border-neutral-300",
      )}
    >
      <span className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden="true"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-neutral-100 text-neutral-600"
        >
          {icon}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{label}</span>
          <span className="block truncate text-xs text-neutral-500">
            {detail}
          </span>
        </span>
      </span>
      <ArrowRight
        className="h-4 w-4 shrink-0 text-neutral-300 transition-colors duration-150 group-hover:text-neutral-500"
        aria-hidden="true"
      />
    </Link>
  );
}
