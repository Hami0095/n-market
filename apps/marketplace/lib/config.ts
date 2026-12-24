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

/**
 * The marketplace's own public origin.
 *
 * Used for canonical URLs, the sitemap and robots.txt, so it must be the
 * origin a visitor actually sees. On Vercel, a preview deployment gets its own
 * hostname; VERCEL_URL carries it, which keeps preview sitemaps pointing at
 * themselves rather than at production.
 */
function readSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_MARKETPLACE_URL;
  if (explicit && explicit.length > 0) return explicit.replace(/\/$/, "");
  const vercel = process.env.NEXT_PUBLIC_VERCEL_URL ?? process.env.VERCEL_URL;
  if (vercel && vercel.length > 0)
    return `https://${vercel.replace(/\/$/, "")}`;
  return "http://localhost:3000";
}

export const config = {
  apiUrl: readApiUrl(),
  siteUrl: readSiteUrl(),
  /**
   * When true, API modules fall back to local sample data if the backend is
   * unreachable or has not implemented an endpoint yet. Intended for local
   * development and design review only — it is off unless explicitly enabled,
   * so a broken production API surfaces as an error rather than fake data.
   */
  useMockFallback: process.env.NEXT_PUBLIC_ENABLE_MOCKS === "true",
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
