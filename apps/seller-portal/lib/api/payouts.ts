import { api } from "./client";

/**
 * The seller's payout account.
 *
 * None of these calls takes a body. The account belongs to whoever is signed
 * in, and the server decides which store that is — this layer has no way to
 * name an account, which is the point: an identifier that reached the server
 * from here could be swapped for someone else's.
 */

export type PayoutStatus = {
  /** True once an account exists for this store. */
  connected: boolean;
  /**
   * True only when Stripe will actually move money to this seller. Onboarding
   * can look finished while this is still false, so this is the only field the
   * UI may use to promise a seller they will be paid.
   */
  payable: boolean;
  requirementsDue: unknown;
};

export type PayoutSession = {
  /** Scoped to one onboarding session, and meant for the browser. */
  clientSecret: string;
  expiresAt: string;
};

export function getStatus(init: RequestInit = {}): Promise<PayoutStatus> {
  return api.request<PayoutStatus>("/seller/connect/status", {
    ...init,
    method: "GET",
  });
}

export function createAccount(): Promise<PayoutStatus> {
  return api.request<PayoutStatus>("/seller/connect/account", {
    method: "POST",
  });
}

export function createSession(): Promise<PayoutSession> {
  return api.request<PayoutSession>("/seller/connect/session", {
    method: "POST",
  });
}
