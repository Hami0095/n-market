/**
 * API service layer.
 *
 * Components import from here, never from `fetch` or a hardcoded URL. Each
 * module documents which of its endpoints exist in `apps/api` today and which
 * are still expected — the authoritative list is
 * `docs/api/frontend-endpoints.md`.
 */
export { api, ApiError, NotImplementedError, settled } from "./client";
export * as authApi from "./auth";
export * as accountApi from "./account";
export * as productsApi from "./products";
export * as storesApi from "./stores";
export * as ordersApi from "./orders";
export * as customersApi from "./customers";
export * as paymentsApi from "./payments";
export * as instagramApi from "./instagram";
export * as contentApi from "./content";
export * as followsApi from "./follows";
export * as creatorsApi from "./creators";
