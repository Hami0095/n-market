import type { AddressSummary, UserSummary } from "@marketplace/types";
import { api } from "./client";

/**
 * Customer account API.
 *
 * These endpoints EXIST in apps/api (`apps/api/src/modules/users`), so there
 * is no mock fallback — the signed-in user's own data is always read from the
 * server.
 */

export function getProfile(): Promise<UserSummary> {
  return api.me();
}

export function updateProfile(input: {
  firstName?: string;
  lastName?: string;
  profileImageUrl?: string | null;
}): Promise<UserSummary> {
  return api.request<UserSummary>("/users/me", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function listAddresses(): Promise<AddressSummary[]> {
  return api.addresses();
}

export type AddressInput = {
  fullName?: string;
  phone?: string;
  label?: string;
  line1: string;
  line2?: string;
  city: string;
  province: string;
  postalCode?: string;
  country?: string;
  deliveryInstructions?: string;
};

export function createAddress(input: AddressInput): Promise<AddressSummary> {
  return api.request<AddressSummary>("/users/me/addresses", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateAddress(
  id: string,
  input: Partial<AddressInput>,
): Promise<AddressSummary> {
  return api.request<AddressSummary>(
    `/users/me/addresses/${encodeURIComponent(id)}`,
    { method: "PATCH", body: JSON.stringify(input) },
  );
}

export function deleteAddress(id: string): Promise<void> {
  return api.request<void>(`/users/me/addresses/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function setDefaultAddress(id: string): Promise<AddressSummary> {
  return api.request<AddressSummary>(
    `/users/me/addresses/${encodeURIComponent(id)}/default`,
    { method: "PATCH" },
  );
}
