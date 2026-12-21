import type {
  AssistanceRequest,
  DelegatedAccessGrant,
  DelegatedPermission,
  DelegatedAuditEntry,
  SellerOnboardingState,
  StorefrontConfigState,
  StorefrontHomepageConfig,
  StorefrontThemeConfig,
} from "@marketplace/types";
import type { OnboardingProgressInput } from "@marketplace/validation/storefront";
import { api, queryString } from "./client";

/**
 * Onboarding, storefront configuration, assisted setup and delegated access.
 *
 * Every call here is real: these endpoints exist in `apps/api` and are listed
 * in `docs/api/frontend-endpoints.md`. There is deliberately no mock fallback —
 * a seller must never be shown a storefront configuration, an assistance
 * request or an access grant that does not exist on the server, because each
 * of those represents a decision somebody actually made about their account.
 *
 * `onBehalfOf` is accepted only where the API accepts it. Publishing and
 * discarding are the seller's own acts and take no such parameter.
 */

/* ---- onboarding -------------------------------------------------- */

export function getOnboarding(): Promise<SellerOnboardingState> {
  return api.request<SellerOnboardingState>("/onboarding");
}

export function saveOnboarding(
  input: OnboardingProgressInput,
): Promise<SellerOnboardingState> {
  return api.request<SellerOnboardingState>("/onboarding", {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

/* ---- storefront configuration ------------------------------------ */

export type StorefrontState = StorefrontConfigState & { assisted: boolean };

export function getStorefrontConfig(
  onBehalfOf?: string,
): Promise<StorefrontState> {
  return api.request<StorefrontState>(
    `/storefront/config${queryString({ onBehalfOf })}`,
  );
}

export function saveTheme(
  theme: StorefrontThemeConfig,
  onBehalfOf?: string,
): Promise<StorefrontConfigState> {
  return api.request<StorefrontConfigState>(
    `/storefront/config/theme${queryString({ onBehalfOf })}`,
    { method: "PUT", body: JSON.stringify(theme) },
  );
}

export function saveHomepage(
  homepage: StorefrontHomepageConfig,
  onBehalfOf?: string,
): Promise<StorefrontConfigState> {
  return api.request<StorefrontConfigState>(
    `/storefront/config/homepage${queryString({ onBehalfOf })}`,
    { method: "PUT", body: JSON.stringify(homepage) },
  );
}

/** Publishing is the seller's own act: no `onBehalfOf`, by design. */
export function publishStorefront(): Promise<StorefrontConfigState> {
  return api.request<StorefrontConfigState>("/storefront/config/publish", {
    method: "POST",
  });
}

export function discardDraft(): Promise<StorefrontConfigState> {
  return api.request<StorefrontConfigState>("/storefront/config/discard", {
    method: "POST",
  });
}

/* ---- assisted setup ---------------------------------------------- */

export function requestAssistance(note?: string): Promise<AssistanceRequest> {
  return api.request<AssistanceRequest>("/assistance", {
    method: "POST",
    body: JSON.stringify(note ? { note } : {}),
  });
}

export function myAssistanceRequests(): Promise<AssistanceRequest[]> {
  return api.request<AssistanceRequest[]>("/assistance/mine");
}

export function cancelAssistance(id: string): Promise<AssistanceRequest> {
  return api.request<AssistanceRequest>(`/assistance/mine/${id}/cancel`, {
    method: "POST",
  });
}

export function approveAssistedSetup(id: string): Promise<AssistanceRequest> {
  return api.request<AssistanceRequest>(`/assistance/mine/${id}/approve`, {
    method: "POST",
  });
}

/* ---- delegated access -------------------------------------------- */

export function myAccessGrants(): Promise<DelegatedAccessGrant[]> {
  return api.request<DelegatedAccessGrant[]>("/delegation/mine");
}

export function approveAccess(
  id: string,
  input: { permissions: DelegatedPermission[]; hours?: number },
): Promise<DelegatedAccessGrant> {
  return api.request<DelegatedAccessGrant>(`/delegation/mine/${id}/approve`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function declineAccess(id: string): Promise<DelegatedAccessGrant> {
  return api.request<DelegatedAccessGrant>(`/delegation/mine/${id}/decline`, {
    method: "POST",
  });
}

export function revokeAccess(id: string): Promise<DelegatedAccessGrant> {
  return api.request<DelegatedAccessGrant>(`/delegation/mine/${id}/revoke`, {
    method: "POST",
  });
}

export function accessActivity(id: string): Promise<DelegatedAuditEntry[]> {
  return api.request<DelegatedAuditEntry[]>(`/delegation/mine/${id}/activity`);
}
