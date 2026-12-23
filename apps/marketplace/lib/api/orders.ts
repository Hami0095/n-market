import type {
  CheckoutDraft,
  OrderDetail,
  OrderSummary,
  OrderTotals,
  Paginated,
} from "@marketplace/types";
import { api, queryString, withMockFallback } from "./client";
import { mockCustomerOrders, findMockOrder } from "../mock/orders";

/**
 * Customer-facing order API.
 *
 * None of these endpoints exist in apps/api yet. The Prisma schema models
 * Order, SellerOrder, OrderItem, Payment and Shipment, but no controller is
 * exposed. See `docs/api/frontend-endpoints.md`.
 */

const LIST = "GET /orders";
const DETAIL = "GET /orders/:reference";
const QUOTE = "POST /checkout/quote";
const PLACE = "POST /orders";

export type CheckoutLineInput = {
  productId: string;
  variantId: string | null;
  quantity: number;
};

/**
 * Asks the server to price an order.
 *
 * The returned totals are authoritative. The client shows its own running
 * subtotal while the customer shops, but the figures the customer agrees to at
 * checkout always come from this call, never from client arithmetic.
 */
export function quoteCheckout(input: {
  lines: CheckoutLineInput[];
  city: string;
  paymentMethod: CheckoutDraft["paymentMethod"];
}): Promise<OrderTotals> {
  return api.request<OrderTotals>("/checkout/quote", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/**
 * Places an order.
 *
 * Returns the created order with its server-assigned reference and payment
 * state. For an online payment this returns a PENDING order plus the payment
 * session to hand to the provider — a successful payment is never assumed or
 * simulated on the client. See `payments.ts`.
 */
export function placeOrder(input: {
  lines: CheckoutLineInput[];
  checkout: CheckoutDraft;
}): Promise<OrderDetail> {
  return api.request<OrderDetail>("/orders", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function listOrders(
  params: { page?: number; pageSize?: number } = {},
  /** Server renders must pass forwardedAuth(); see ./server-auth. */
  init: RequestInit = {},
): Promise<Paginated<OrderSummary>> {
  return withMockFallback(
    LIST,
    () =>
      api.request<Paginated<OrderSummary>>(
        `/orders${queryString(params)}`,
        init,
      ),
    () => ({
      items: mockCustomerOrders,
      page: 1,
      pageSize: mockCustomerOrders.length,
      total: mockCustomerOrders.length,
      hasMore: false,
    }),
  );
}

export function getOrder(
  reference: string,
  /** Server renders must pass forwardedAuth(); see ./server-auth. */
  init: RequestInit = {},
): Promise<OrderDetail> {
  return withMockFallback(
    DETAIL,
    () =>
      api.request<OrderDetail>(
        `/orders/${encodeURIComponent(reference)}`,
        init,
      ),
    () => {
      const order = findMockOrder(reference);
      if (!order) throw new Error(`Order ${reference} was not found.`);
      return order;
    },
  );
}

export function cancelOrder(reference: string, reason: string) {
  return api.request<OrderDetail>(
    `/orders/${encodeURIComponent(reference)}/cancel`,
    { method: "POST", body: JSON.stringify({ reason }) },
  );
}

export const orderEndpoints = { LIST, DETAIL, QUOTE, PLACE } as const;
