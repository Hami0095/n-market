/**
 * Runtime configuration.
 *
 * API URLs are never hardcoded in components. Read them from here so a single
 * environment variable controls every request the app makes.
 */
function readApiUrl(): string {
  const value = process.env.NEXT_PUBLIC_API_URL;
  if (value && value.length > 0) return value.replace(/\/$/, "");
  // Matches apps/api's default prefix in local development.
  return "http://localhost:3001/v1";
}

export const config = {
  apiUrl: readApiUrl(),
  /**
   * When true, API modules fall back to local sample data if the backend is
   * unreachable or has not implemented an endpoint yet. Intended for local
   * development and design review only — it is off unless explicitly enabled,
   * so a broken production API surfaces as an error rather than fake data.
   */
  useMockFallback: process.env.NEXT_PUBLIC_ENABLE_MOCKS === "true",
  /**
   * Stripe's publishable key, or null when none is configured.
   *
   * Publishable keys are designed to be public; the secret key stays on the
   * API and never reaches this bundle. Null is meaningful: online payment is
   * offered only when a key exists, so an unconfigured deployment shows the
   * option as unavailable rather than failing at the last step of checkout.
   */
  stripePublishableKey:
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() || null,
  /** The seller portal is a separate application on its own origin. */
  sellerPortalUrl: (
    process.env.NEXT_PUBLIC_SELLER_PORTAL_URL ?? "http://localhost:3002"
  ).replace(/\/$/, ""),
  storeUrl(username: string): string {
    return `/creator/${encodeURIComponent(username)}`;
  },
  productUrl(slug: string): string {
    return `/product/${encodeURIComponent(slug)}`;
  },
} as const;
