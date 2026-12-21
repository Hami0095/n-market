import type { AuthResult, UserSummary } from "@marketplace/types";
import { api } from "./client";

/**
 * Customer authentication.
 *
 * All of these endpoints EXIST in apps/api (`apps/api/src/modules/auth`), so
 * there is no mock fallback here — an auth failure must always be real.
 * Sessions are carried in httpOnly cookies; the client never reads or stores a
 * token, and `ApiClient` refreshes expired access tokens transparently.
 */

export type RegisterInput = {
  email: string;
  phone: string;
  password: string;
  firstName?: string;
  lastName?: string;
};

export type LoginInput = { identifier: string; password: string };

export function register(input: RegisterInput): Promise<AuthResult> {
  return api.register(input);
}

export function login(input: LoginInput): Promise<AuthResult> {
  return api.login(input);
}

export function logout(): Promise<{ success: true }> {
  return api.logout();
}

/** Returns the signed-in user, or null when there is no valid session. */
export async function getCurrentUser(): Promise<UserSummary | null> {
  try {
    return await api.me();
  } catch {
    return null;
  }
}

export function verifyEmail(input: { contact: string; code: string }) {
  return api.request<{ success: true }>("/auth/verify-email", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function verifyPhone(input: { contact: string; code: string }) {
  return api.request<{ success: true }>("/auth/verify-phone", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function resendVerification(input: { identifier: string }) {
  return api.request<{ success: true }>("/auth/resend-verification", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function forgotPassword(input: { identifier: string }) {
  return api.request<{ success: true }>("/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function resetPassword(input: {
  identifier: string;
  code: string;
  password: string;
}) {
  return api.request<{ success: true }>("/auth/reset-password", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
