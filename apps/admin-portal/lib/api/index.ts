/** Admin API layer. Components never call `fetch` or hold a URL. */
export { api, ApiError, NotImplementedError, settled } from "./client";
export * as adminApi from "./admin";
export * as assistanceApi from "./assistance";
