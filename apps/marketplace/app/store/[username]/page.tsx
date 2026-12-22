import { permanentRedirect } from "next/navigation";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ username: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * The old storefront URL.
 *
 * A seller and a creator were never two things — one `Store` row backs both —
 * so there is now one public page for each seller at `/creator/<handle>`. This
 * route stays behind as a permanent redirect because handles have already been
 * shared: a link in an Instagram bio must not break because we renamed a path.
 *
 * The query string carries over so a category link still lands on its
 * category. Only the values Next gives us are forwarded, and they go into a
 * path we build ourselves, so this cannot be pointed at another origin.
 */
export default async function LegacyStorefrontPage({
  params,
  searchParams,
}: PageProps) {
  const [{ username }, query] = await Promise.all([params, searchParams]);

  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (typeof value === "string") search.append(key, value);
    else if (Array.isArray(value)) {
      for (const entry of value) search.append(key, entry);
    }
  }

  const suffix = search.size > 0 ? `?${search.toString()}` : "";
  permanentRedirect(`/creator/${encodeURIComponent(username)}${suffix}`);
}
