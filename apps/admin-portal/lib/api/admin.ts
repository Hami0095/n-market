import type {
  AdminSeller,
  Category,
  Dispute,
  ModerationItem,
  OrderSummary,
  SellerVerificationStatus,
} from "@marketplace/types";
import { api, queryString, withMockFallback } from "./client";
import {
  mockAdminCategories,
  mockDisputes,
  mockModerationQueue,
  mockPlatformOrders,
  mockSellers,
} from "../mock/data";

/**
 * Platform administration API.
 *
 * None of these endpoints exist in apps/api yet — there is no admin module.
 * Every write here will fail until one is built, and the UI surfaces that
 * failure rather than pretending the action succeeded. Expected contracts are
 * in `docs/api/frontend-endpoints.md`.
 *
 * Authorisation is a SERVER concern: these routes must be restricted to the
 * ADMIN role. Hiding the admin app behind a different port is not access
 * control.
 */

export function listSellers(
  params: { q?: string; verification?: SellerVerificationStatus | "ALL" } = {},
): Promise<AdminSeller[]> {
  return withMockFallback(
    "GET /admin/sellers",
    () =>
      api.request<AdminSeller[]>(
        `/admin/sellers${queryString({
          q: params.q,
          verification:
            params.verification === "ALL" ? undefined : params.verification,
        })}`,
      ),
    () => {
      const needle = params.q?.trim().toLowerCase();
      return mockSellers.filter((seller) => {
        if (
          params.verification &&
          params.verification !== "ALL" &&
          seller.verification !== params.verification
        ) {
          return false;
        }
        if (
          needle &&
          !`${seller.storeName} ${seller.username} ${seller.ownerName} ${seller.email}`
            .toLowerCase()
            .includes(needle)
        ) {
          return false;
        }
        return true;
      });
    },
  );
}

export function setSellerVerification(
  id: string,
  verification: SellerVerificationStatus,
  note?: string,
): Promise<AdminSeller> {
  return api.request<AdminSeller>(
    `/admin/sellers/${encodeURIComponent(id)}/verification`,
    { method: "PATCH", body: JSON.stringify({ verification, note }) },
  );
}

export function listModerationQueue(
  params: { kind?: "STORE" | "PRODUCT" | "ALL" } = {},
): Promise<ModerationItem[]> {
  return withMockFallback(
    "GET /admin/moderation",
    () =>
      api.request<ModerationItem[]>(
        `/admin/moderation${queryString({
          kind: params.kind === "ALL" ? undefined : params.kind,
        })}`,
      ),
    () =>
      mockModerationQueue.filter((item) =>
        params.kind && params.kind !== "ALL" ? item.kind === params.kind : true,
      ),
  );
}

export function decideModeration(
  id: string,
  decision: "APPROVED" | "REJECTED",
  reason?: string,
): Promise<ModerationItem> {
  return api.request<ModerationItem>(
    `/admin/moderation/${encodeURIComponent(id)}`,
    { method: "PATCH", body: JSON.stringify({ decision, reason }) },
  );
}

export function listCategories(): Promise<Category[]> {
  return withMockFallback(
    "GET /admin/categories",
    () => api.request<Category[]>("/admin/categories"),
    () => mockAdminCategories,
  );
}

export function createCategory(input: {
  name: string;
  slug: string;
}): Promise<Category> {
  return api.request<Category>("/admin/categories", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deleteCategory(id: string): Promise<void> {
  return api.request<void>(`/admin/categories/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function listOrders(
  params: { q?: string } = {},
): Promise<OrderSummary[]> {
  return withMockFallback(
    "GET /admin/orders",
    () => api.request<OrderSummary[]>(`/admin/orders${queryString(params)}`),
    () => {
      const needle = params.q?.trim().toLowerCase();
      return mockPlatformOrders.filter((order) =>
        needle
          ? `${order.reference} ${order.store.name}`
              .toLowerCase()
              .includes(needle)
          : true,
      );
    },
  );
}

export function listDisputes(): Promise<Dispute[]> {
  return withMockFallback(
    "GET /admin/disputes",
    () => api.request<Dispute[]>("/admin/disputes"),
    () => mockDisputes,
  );
}

export function resolveDispute(
  id: string,
  outcome: "REFUND_CUSTOMER" | "REJECT_CLAIM",
  note: string,
): Promise<Dispute> {
  return api.request<Dispute>(
    `/admin/disputes/${encodeURIComponent(id)}/resolve`,
    { method: "POST", body: JSON.stringify({ outcome, note }) },
  );
}
