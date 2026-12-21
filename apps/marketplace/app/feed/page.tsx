import type { Metadata } from "next";
import { SectionHeader } from "../../components/marketing/section-header";
import { ContentFeed } from "../../components/creator/content-feed";

export const metadata: Metadata = {
  title: "Feed",
  description:
    "Posts from sellers across the marketplace, with the creators you follow first.",
};

/**
 * The buyer's feed.
 *
 * The page is static; the feed inside it is client-rendered, because its order
 * depends on who is looking. Nothing here is cached for the wrong person.
 */
export default function FeedPage() {
  return (
    <div className="page-shell py-10 sm:py-14">
      <SectionHeader
        overline="From our sellers"
        title="Feed"
        description="Posts from across the marketplace. Creators you follow come first."
      />
      <ContentFeed className="mt-8" limit={48} />
    </div>
  );
}
