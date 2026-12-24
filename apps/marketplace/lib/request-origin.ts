import { headers } from "next/headers";
import { config } from "./config";

/**
 * The origin this request actually arrived on, e.g. `https://trinklin.com`.
 *
 * Read from the request rather than from NEXT_PUBLIC_MARKETPLACE_URL because
 * that variable is inlined at build time. If it is missing or wrong when the
 * bundle is built, robots.txt and the sitemap silently advertise
 * `http://localhost:3000` to crawlers -- a failure that looks fine in review
 * and quietly costs every page its indexing. The request headers cannot be
 * misconfigured, and they make a preview deployment describe itself rather
 * than production.
 *
 * `x-forwarded-proto` and `host` are set by Vercel's proxy. The configured
 * value is the fallback for anywhere they are absent.
 */
export async function requestOrigin(): Promise<string> {
  try {
    const headerList = await headers();
    const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
    if (host) {
      const proto =
        headerList.get("x-forwarded-proto") ??
        (host.startsWith("localhost") || host.startsWith("127.0.0.1")
          ? "http"
          : "https");
      return `${proto}://${host}`.replace(/\/$/, "");
    }
  } catch {
    // headers() is unavailable in a static render; fall through.
  }
  return config.siteUrl;
}
