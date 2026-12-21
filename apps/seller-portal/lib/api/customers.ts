import type { SellerCustomer, SellerCustomerDetail } from "@marketplace/types";
import { api, queryString, withMockFallback } from "./client";
import {
  mockSellerCustomerDetails,
  mockSellerCustomers,
} from "../mock/customers";

/**
 * Seller's customers.
 *
 * Scoping is a SERVER responsibility: these endpoints must return only the
 * customers who have ordered from the signed-in seller. The frontend does not
 * and cannot filter another seller's customers out.
 */

export function listCustomers(
  params: { q?: string } = {},
): Promise<SellerCustomer[]> {
  return withMockFallback(
    "GET /seller/customers",
    () =>
      api.request<SellerCustomer[]>(`/seller/customers${queryString(params)}`),
    () => {
      const needle = params.q?.trim().toLowerCase();
      return mockSellerCustomers.filter((customer) =>
        needle
          ? `${customer.name} ${customer.phone} ${customer.email ?? ""}`
              .toLowerCase()
              .includes(needle)
          : true,
      );
    },
  );
}

export function getCustomer(id: string): Promise<SellerCustomerDetail> {
  return withMockFallback(
    "GET /seller/customers/:id",
    () =>
      api.request<SellerCustomerDetail>(
        `/seller/customers/${encodeURIComponent(id)}`,
      ),
    () => {
      const customer = mockSellerCustomerDetails.find(
        (entry) => entry.id === id,
      );
      if (!customer) throw new Error("That customer could not be found.");
      return customer;
    },
  );
}
