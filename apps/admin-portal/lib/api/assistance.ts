import type {
  AssistanceRequest,
  AssistanceRequestStatus,
  AssistedModeState,
  DelegatedAccessGrant,
  DelegatedPermission,
  StorefrontConfigState,
  StorefrontHomepageConfig,
  StorefrontThemeConfig,
} from "@marketplace/types";
import { api, queryString } from "./client";

/**
 * Assisted seller setup and delegated access, from the administrator's side.
 *
 * Unlike the rest of this app's API layer, every endpoint here EXISTS in
 * `apps/api` and is enforced server-side. There is no mock fallback and there
 * never should be: an administrator must never see an access grant, a
 * permission or an expiry that the server does not actually hold, because
 * acting on a fake grant is acting without the seller's consent.
 *
 * Three limits are worth stating plainly, because this module cannot work
 * around them and must not appear to:
 *
 *   - Access is granted by the SELLER, not requested into existence here.
 *   - Granted permissions are never wider than what was requested, and the
 *     server intersects them again on every call.
 *   - Publishing a storefront is not delegable at all. `onBehalfOf` is not
 *     accepted on the publish endpoint, so assisted setup always ends with
 *     the seller publishing their own store.
 */

export function listRequests(
  status?: AssistanceRequestStatus,
): Promise<AssistanceRequest[]> {
  return api.request<AssistanceRequest[]>(
    `/assistance${queryString({ status })}`,
  );
}

export function setRequestStatus(
  id: string,
  status: AssistanceRequestStatus,
): Promise<AssistanceRequest> {
  return api.request<AssistanceRequest>(`/assistance/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export function listMyAccessRequests(): Promise<DelegatedAccessGrant[]> {
  return api.request<DelegatedAccessGrant[]>("/delegation/requests");
}

export function requestAccess(input: {
  sellerProfileId: string;
  permissions: DelegatedPermission[];
  reason: string;
  hours?: number;
  assistanceRequestId?: string;
}): Promise<DelegatedAccessGrant> {
  return api.request<DelegatedAccessGrant>("/delegation/requests", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** What this administrator currently holds over one seller, if anything. */
export function activeAccess(
  sellerProfileId: string,
): Promise<AssistedModeState> {
  return api.request<AssistedModeState>(
    `/delegation/requests/${sellerProfileId}/active`,
  );
}

/* ---- working on a seller's storefront ---------------------------- */

export type AssistedStorefrontState = StorefrontConfigState & {
  assisted: boolean;
};

export function getStorefront(
  sellerProfileId: string,
): Promise<AssistedStorefrontState> {
  return api.request<AssistedStorefrontState>(
    `/storefront/config${queryString({ onBehalfOf: sellerProfileId })}`,
  );
}

export function saveTheme(
  sellerProfileId: string,
  theme: StorefrontThemeConfig,
): Promise<StorefrontConfigState> {
  return api.request<StorefrontConfigState>(
    `/storefront/config/theme${queryString({ onBehalfOf: sellerProfileId })}`,
    { method: "PUT", body: JSON.stringify(theme) },
  );
}

export function saveHomepage(
  sellerProfileId: string,
  homepage: StorefrontHomepageConfig,
): Promise<StorefrontConfigState> {
  return api.request<StorefrontConfigState>(
    `/storefront/config/homepage${queryString({ onBehalfOf: sellerProfileId })}`,
    { method: "PUT", body: JSON.stringify(homepage) },
  );
}
