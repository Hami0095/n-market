"use client";

import type { AddressSummary } from "@marketplace/types";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogPresence,
  EmptyState,
  Field,
  Input,
  Skeleton,
  Textarea,
  formatPhone,
} from "@marketplace/ui";
import { PROVINCES } from "@marketplace/validation/commerce";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { accountApi } from "../../lib/api";
import type { AddressInput } from "../../lib/api/account";
import { SectionPanel, StatusLine } from "./section";

/** Saved delivery addresses. */
export function AddressesSection() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<AddressSummary | "new" | null>(null);
  const [removing, setRemoving] = useState<AddressSummary | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const addresses = useQuery({
    queryKey: ["account", "addresses"],
    queryFn: accountApi.listAddresses,
  });

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["account", "addresses"] });

  const makeDefault = useMutation({
    mutationFn: (id: string) => accountApi.makeAddressDefault(id),
    onSuccess: async () => {
      setMessage("Default address updated.");
      setError(null);
      await refresh();
    },
    onError: (reason) => setError(accountApi.accountError(reason)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => accountApi.removeAddress(id),
    onSuccess: async () => {
      setRemoving(null);
      setMessage("Address removed.");
      setError(null);
      await refresh();
    },
    onError: (reason) => setError(accountApi.accountError(reason)),
  });

  const rows = addresses.data ?? [];

  return (
    <div className="space-y-4">
      <SectionPanel
        title="Delivery addresses"
        description="Where your orders are sent. The default is pre-filled at checkout."
        actions={
          <Button size="sm" variant="outline" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add address
          </Button>
        }
      >
        {addresses.isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-32 rounded-md" />
            <Skeleton className="h-32 rounded-md" />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            variant="inline"
            icon={<MapPin className="h-5 w-5" aria-hidden="true" />}
            title="No saved addresses"
            description="Save an address now and checkout will be a step shorter next time."
            action={
              <Button size="sm" onClick={() => setEditing("new")}>
                Add your first address
              </Button>
            }
          />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {rows.map((address) => (
              <li
                key={address.id}
                className="rounded-md border border-neutral-200 p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {address.fullName ?? address.label ?? "Address"}
                    </p>
                    {address.label && address.fullName ? (
                      <p className="text-xs text-neutral-400">
                        {address.label}
                      </p>
                    ) : null}
                  </div>
                  {address.isDefault ? (
                    <Badge variant="lime" size="sm">
                      Default
                    </Badge>
                  ) : null}
                </div>

                <address className="mt-2 text-xs not-italic leading-relaxed text-neutral-500">
                  {address.line1}
                  {address.line2 ? `, ${address.line2}` : ""}
                  <br />
                  {address.city}, {address.province} {address.postalCode}
                  <br />
                  {address.phone ? formatPhone(address.phone) : null}
                </address>

                <div className="mt-3 flex flex-wrap items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditing(address)}
                  >
                    Edit
                  </Button>
                  {address.isDefault ? null : (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={
                          makeDefault.isPending &&
                          makeDefault.variables === address.id
                        }
                        onClick={() => makeDefault.mutate(address.id)}
                      >
                        Make default
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-neutral-500"
                        onClick={() => setRemoving(address)}
                      >
                        Remove
                      </Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {error ? (
          <div className="mt-4">
            <StatusLine tone="error">{error}</StatusLine>
          </div>
        ) : message ? (
          <div className="mt-4">
            <StatusLine tone="success">{message}</StatusLine>
          </div>
        ) : null}
      </SectionPanel>

      <AddressDialog
        target={editing}
        onClose={() => setEditing(null)}
        onSaved={async (text) => {
          setMessage(text);
          setError(null);
          setEditing(null);
          await refresh();
        }}
      />

      <Dialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
      >
        <DialogPresence open={removing !== null}>
          <DialogContent
            title="Remove this address?"
            description={
              removing
                ? `${removing.line1}, ${removing.city} will be removed from your saved addresses.`
                : undefined
            }
            size="sm"
          >
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setRemoving(null)}>
                Keep it
              </Button>
              <Button
                variant="danger"
                loading={remove.isPending}
                onClick={() => removing && remove.mutate(removing.id)}
              >
                Remove address
              </Button>
            </div>
          </DialogContent>
        </DialogPresence>
      </Dialog>
    </div>
  );
}

function AddressDialog({
  target,
  onClose,
  onSaved,
}: {
  target: AddressSummary | "new" | null;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const isNew = target === "new";
  const address = target && target !== "new" ? target : undefined;

  const save = useMutation({
    mutationFn: (input: AddressInput) => {
      if (address) {
        // An existing address keeps its default flag; that is changed by the
        // dedicated "Make default" action.
        const rest = { ...input };
        delete rest.isDefault;
        return accountApi.updateAddress(address.id, rest);
      }
      return accountApi.createAddress(input);
    },
    onSuccess: () => onSaved(isNew ? "Address saved." : "Address updated."),
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();
    save.mutate({
      fullName: value("fullName"),
      phone: value("phone"),
      label: value("label") || undefined,
      line1: value("line1"),
      line2: value("line2") || undefined,
      city: value("city"),
      province: value("province"),
      postalCode: value("postalCode"),
      country: value("country") || "Pakistan",
      deliveryInstructions: value("deliveryInstructions") || undefined,
      ...(isNew ? { isDefault: form.get("isDefault") === "on" } : {}),
    });
  }

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogPresence open={target !== null}>
        <DialogContent
          title={isNew ? "Add an address" : "Edit address"}
          size="lg"
        >
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name">
                {(field) => (
                  <Input
                    {...field}
                    name="fullName"
                    defaultValue={address?.fullName ?? ""}
                    autoComplete="name"
                    required
                  />
                )}
              </Field>
              <Field label="Phone">
                {(field) => (
                  <Input
                    {...field}
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    defaultValue={address?.phone ?? ""}
                    placeholder="03XX XXXXXXX"
                    autoComplete="tel"
                    required
                  />
                )}
              </Field>
            </div>

            <Field
              label="Label"
              optional
              hint="Home, Office — for your reference."
            >
              {(field) => (
                <Input
                  {...field}
                  name="label"
                  defaultValue={address?.label ?? ""}
                  placeholder="Home"
                />
              )}
            </Field>

            <Field label="Address line 1">
              {(field) => (
                <Input
                  {...field}
                  name="line1"
                  defaultValue={address?.line1 ?? ""}
                  autoComplete="address-line1"
                  required
                />
              )}
            </Field>

            <Field label="Address line 2" optional>
              {(field) => (
                <Input
                  {...field}
                  name="line2"
                  defaultValue={address?.line2 ?? ""}
                  autoComplete="address-line2"
                />
              )}
            </Field>

            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="City">
                {(field) => (
                  <Input
                    {...field}
                    name="city"
                    defaultValue={address?.city ?? ""}
                    autoComplete="address-level2"
                    required
                  />
                )}
              </Field>
              <Field label="Province">
                {(field) => (
                  <select
                    {...field}
                    name="province"
                    defaultValue={address?.province ?? ""}
                    required
                    className="h-10 w-full rounded-md border border-neutral-300 bg-surface px-3 text-sm transition-colors duration-150 focus-visible:border-ink"
                  >
                    <option value="" disabled>
                      Select
                    </option>
                    {PROVINCES.map((province) => (
                      <option key={province} value={province}>
                        {province}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="Postal code">
                {(field) => (
                  <Input
                    {...field}
                    name="postalCode"
                    defaultValue={address?.postalCode ?? ""}
                    inputMode="numeric"
                    autoComplete="postal-code"
                    required
                  />
                )}
              </Field>
            </div>

            <input
              type="hidden"
              name="country"
              value={address?.country ?? "Pakistan"}
            />

            <Field label="Delivery instructions" optional>
              {(field) => (
                <Textarea
                  {...field}
                  name="deliveryInstructions"
                  rows={2}
                  defaultValue={address?.deliveryInstructions ?? ""}
                  placeholder="Landmark, gate number, or when to call."
                />
              )}
            </Field>

            {isNew ? (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="isDefault"
                  className="h-4 w-4 rounded-sm border-neutral-300 accent-ink"
                />
                Make this my default address
              </label>
            ) : null}

            {save.isError ? (
              <StatusLine tone="error">
                {accountApi.accountError(save.error)}
              </StatusLine>
            ) : null}

            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" loading={save.isPending}>
                {isNew ? "Save address" : "Save changes"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </DialogPresence>
    </Dialog>
  );
}
