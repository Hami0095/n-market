import type {
  OrderDetail,
  OrderStatus,
  OrderSummary,
} from "@marketplace/types";
import { api, queryString, withMockFallback } from "./client";
import { mockSellerOrderDetails, mockSellerOrders } from "../mock/orders";

/**
 * Seller order management.
 *
 * Served by `GET/PATCH /seller/orders` in apps/api, scoped server-side to the
 * authenticated seller's own store. The mock fallback stays for local work
 * without an API running; it no longer stands in for a missing endpoint.
 *
 * Status changes are deliberately a server action — the client asks for a
 * transition and renders what the server returns, so the order's real state is
 * never inferred locally.
 */

export function listOrders(
  params: { status?: OrderStatus | "ALL"; q?: string } = {},
): Promise<OrderSummary[]> {
  return withMockFallback(
    "GET /seller/orders",
    () =>
      api.request<OrderSummary[]>(
        `/seller/orders${queryString({
          status: params.status === "ALL" ? undefined : params.status,
          q: params.q,
        })}`,
      ),
    () => {
      const needle = params.q?.trim().toLowerCase();
      return mockSellerOrders.filter((order) => {
        if (
          params.status &&
          params.status !== "ALL" &&
          order.status !== params.status
        ) {
          return false;
        }
        if (needle && !order.reference.toLowerCase().includes(needle))
          return false;
        return true;
      });
    },
  );
}

export function getOrder(reference: string): Promise<OrderDetail> {
  return withMockFallback(
    "GET /seller/orders/:reference",
    () =>
      api.request<OrderDetail>(
        `/seller/orders/${encodeURIComponent(reference)}`,
      ),
    () => {
      const order = mockSellerOrderDetails.find(
        (entry) => entry.reference === reference,
      );
      if (!order) throw new Error("That order could not be found.");
      return order;
    },
  );
}

/** Asks the server to move an order to the next status. */
export function updateOrderStatus(
  reference: string,
  status: OrderStatus,
  options: { trackingNumber?: string; courier?: string; reason?: string } = {},
): Promise<OrderDetail> {
  return api.request<OrderDetail>(
    `/seller/orders/${encodeURIComponent(reference)}/status`,
    { method: "PATCH", body: JSON.stringify({ status, ...options }) },
  );
}
