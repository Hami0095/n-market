import type { MetadataRoute } from "next";
import { requestOrigin } from "../lib/request-origin";

/**
 * robots.txt.
 *
 * Preview and staging deployments must not be indexed: a crawler that finds
 * them serves duplicate pages under a URL customers should never see, and
 * splits the ranking of the real site. Vercel sets VERCEL_ENV to `preview` on
 * every non-production deployment, which is what distinguishes them.
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const base = await requestOrigin();
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") {
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          // Signed-in surfaces. Nothing here is useful in a search result,
          // and a crawler following them only ever reaches a sign-in page.
          "/account",
          "/cart",
          "/checkout",
          "/auth/",
          "/login",
          "/register",
          "/verify",
          // Search result pages generate unbounded URL variations that
          // compete with the catalogue pages meant to rank.
          "/search",
        ],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
