import type { MetadataRoute } from "next";

/**
 * Nothing here belongs in a search result. Every page is behind a sign-in and
 * exists for one account's own data, so a crawler reaching it finds only a
 * login screen -- while the hostname itself becomes publicly discoverable,
 * which is free reconnaissance for anyone looking for an admin surface.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", disallow: "/" }] };
}
