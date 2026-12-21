import { apiClient } from "@marketplace/api-client";
import type {
  AddressSummary,
  ContactType,
  UserContactSummary,
  UserSummary,
} from "@marketplace/types";

/**
 * Account API.
 *
 * These endpoints exist in `apps/api` today. Calls go through `apiClient`,
 * which carries the session cookie and refreshes an expired access token once
 * before failing — so authentication behaviour is unchanged from the original
 * account screen.
 *
 * There is deliberately no mock fallback here: an account screen showing
 * someone else's plausible-looking data would be worse than an error.
 */

export type ContactDelivery = {
  status: string;
  /** Development-only preview of the code the API would send. */
  previewCode?: string;
};

export function getProfile(): Promise<UserSummary> {
  return apiClient.me();
}

export function listContacts(): Promise<UserContactSummary[]> {
  return apiClient.request<UserContactSummary[]>("/users/me/contacts");
}

export function listAddresses(): Promise<AddressSummary[]> {
  return apiClient.addresses();
}

export type ProfileInput = {
  firstName: string;
  lastName: string;
  profileImageUrl: string | null;
};

export function updateProfile(input: ProfileInput): Promise<UserSummary> {
  return apiClient.request<UserSummary>("/users/me", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function addContact(input: {
  type: ContactType;
  value: string;
}): Promise<{ delivery: ContactDelivery }> {
  return apiClient.request<{ delivery: ContactDelivery }>(
    "/users/me/contacts",
    { method: "POST", body: JSON.stringify(input) },
  );
}

export function verifyContact(input: {
  type: ContactType;
  contact: string;
  code: string;
}): Promise<unknown> {
  return apiClient.request(
    input.type === "EMAIL" ? "/auth/verify-email" : "/auth/verify-phone",
    {
      method: "POST",
      body: JSON.stringify({ contact: input.contact, code: input.code }),
    },
  );
}

export function resendVerification(
  identifier: string,
): Promise<{ delivery?: ContactDelivery }> {
  return apiClient.request<{ delivery?: ContactDelivery }>(
    "/auth/resend-verification",
    { method: "POST", body: JSON.stringify({ identifier }) },
  );
}

export function makeContactPrimary(contactId: string): Promise<unknown> {
  return apiClient.request(
    `/users/me/contacts/${encodeURIComponent(contactId)}/primary`,
    { method: "PATCH" },
  );
}

export function removeContact(contactId: string): Promise<unknown> {
  return apiClient.request(
    `/users/me/contacts/${encodeURIComponent(contactId)}`,
    { method: "DELETE" },
  );
}

export type AddressInput = {
  fullName: string;
  phone: string;
  label?: string;
  line1: string;
  line2?: string;
  city: string;
  province: string;
  postalCode: string;
  country: string;
  deliveryInstructions?: string;
  isDefault?: boolean;
};

export function createAddress(input: AddressInput): Promise<AddressSummary> {
  return apiClient.request<AddressSummary>("/users/me/addresses", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateAddress(
  addressId: string,
  input: Omit<AddressInput, "isDefault">,
): Promise<AddressSummary> {
  return apiClient.request<AddressSummary>(
    `/users/me/addresses/${encodeURIComponent(addressId)}`,
    { method: "PATCH", body: JSON.stringify(input) },
  );
}

export function makeAddressDefault(addressId: string): Promise<unknown> {
  return apiClient.request(
    `/users/me/addresses/${encodeURIComponent(addressId)}/default`,
    { method: "PATCH" },
  );
}

export function removeAddress(addressId: string): Promise<unknown> {
  return apiClient.request(
    `/users/me/addresses/${encodeURIComponent(addressId)}`,
    { method: "DELETE" },
  );
}

/**
 * Starts a password reset for a verified contact.
 *
 * There is no change-password endpoint, so this reuses the same reset flow the
 * sign-in screen uses rather than presenting a form that cannot work.
 */
export function requestPasswordReset(
  identifier: string,
): Promise<{ delivery?: ContactDelivery }> {
  return apiClient.request<{ delivery?: ContactDelivery }>(
    "/auth/forgot-password",
    { method: "POST", body: JSON.stringify({ identifier }) },
  );
}

export function signOut(): Promise<{ success: true }> {
  return apiClient.logout();
}

/** Maps an API failure to something a customer can act on. */
export function accountError(reason: unknown): string {
  if (hasStatus(reason, 401))
    return "Your session expired. Please sign in again.";
  if (hasStatus(reason, 409))
    return "That conflicts with another detail on your account.";
  if (hasStatus(reason, 429))
    return "Too many attempts. Please wait a moment and try again.";
  if (hasStatus(reason, 400)) return "Check the information and try again.";
  return "We could not save that change. Please try again.";
}

export function hasStatus(reason: unknown, status: number): boolean {
  return (
    typeof reason === "object" &&
    reason !== null &&
    "status" in reason &&
    (reason as { status: unknown }).status === status
  );
}
