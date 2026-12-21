import { ApiClient, ApiError } from "@marketplace/api-client";
import { config } from "../config";

/**
 * The single HTTP client for this app. Components never call `fetch`
 * directly and never see a URL — they call a domain module in this folder.
 */
export const api = new ApiClient(config.apiUrl);

export { ApiError };

/** Thrown when an endpoint the frontend needs is not implemented yet. */
export class NotImplementedError extends Error {
  constructor(readonly endpoint: string) {
    super(
      `The API endpoint ${endpoint} is not available. See docs/api/frontend-endpoints.md.`,
    );
    this.name = "NotImplementedError";
  }
}

/** True when the failure means "this endpoint does not exist on the server". */
function isMissingEndpoint(error: unknown): boolean {
  if (error instanceof NotImplementedError) return true;
  if (error instanceof ApiError)
    return error.status === 404 || error.status === 501;
  // A network-level failure — the API is not running at all.
  return error instanceof TypeError;
}

/**
 * Runs a real API call, falling back to local sample data when the endpoint is
 * missing or the API is unreachable.
 *
 * The fallback is **development scaffolding**. It is active only when
 * `NEXT_PUBLIC_ENABLE_MOCKS=true`, so a genuine production outage surfaces as
 * an error the user can see rather than as plausible-looking fake data. It
 * also never masks a real error — a 400, 401, 403 or 500 is always rethrown.
 */
export async function withMockFallback<T>(
  endpoint: string,
  call: () => Promise<T>,
  mock: () => T | Promise<T>,
): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (config.useMockFallback && isMissingEndpoint(error)) {
      if (process.env.NODE_ENV !== "production") {
        console.warn(
          `[api] ${endpoint} unavailable — serving local sample data. ` +
            `Set NEXT_PUBLIC_ENABLE_MOCKS=false to surface this as an error.`,
        );
      }
      return await mock();
    }
    throw error;
  }
}

/** Serialises a query object, dropping undefined and empty values. */
export function queryString(params: Record<string, unknown>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const serialised = search.toString();
  return serialised ? `?${serialised}` : "";
}

/**
 * Resolves a call to a fallback value instead of throwing.
 *
 * Discovery pages are built from several independent sections. One unavailable
 * endpoint should degrade that section to an empty state, not blank the whole
 * page. Use this only where an empty result is a truthful thing to show —
 * never to make a failed write or an auth error look like a success.
 */
export async function settled<T>(
  call: Promise<T>,
  fallback: T,
  context: string,
): Promise<T> {
  try {
    return await call;
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(
        `[api] ${context} failed, rendering an empty section.`,
        error,
      );
    }
    return fallback;
  }
}
