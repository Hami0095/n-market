/**
 * Seller portal runtime configuration.
 *
 * API and cross-app URLs are read here, never hardcoded in a component.
 */
export const config = {
  apiUrl: (
    process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/v1"
  ).replace(/\/$/, ""),
  marketplaceUrl: (
    process.env.NEXT_PUBLIC_MARKETPLACE_URL ?? "http://localhost:3000"
  ).replace(/\/$/, ""),
  /** See the note on the marketplace's equivalent flag. */
  useMockFallback: process.env.NEXT_PUBLIC_ENABLE_MOCKS === "true",
  /**
   * Stripe's publishable key, used to render the embedded payout onboarding.
   *
   * Publishable by definition — it identifies the platform to Stripe and
   * grants nothing. The secret key never reaches this app, and neither does a
   * connected account id.
   */
  stripePublishableKey:
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() ?? "",
  /** Public URL of a seller's storefront on the marketplace app. */
  storefrontUrl(username: string): string {
    return `${this.marketplaceUrl}/creator/${encodeURIComponent(username)}`;
  },
} as const;
