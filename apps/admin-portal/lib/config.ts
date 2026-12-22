/** Admin interface runtime configuration. */
export const config = {
  apiUrl: (
    process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/v1"
  ).replace(/\/$/, ""),
  marketplaceUrl: (
    process.env.NEXT_PUBLIC_MARKETPLACE_URL ?? "http://localhost:3000"
  ).replace(/\/$/, ""),
  useMockFallback: process.env.NEXT_PUBLIC_ENABLE_MOCKS === "true",
  storefrontUrl(username: string): string {
    return `${this.marketplaceUrl}/creator/${encodeURIComponent(username)}`;
  },
} as const;
