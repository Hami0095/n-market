import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ProductCard, PublicContentPost } from "@marketplace/types";
import { Separator } from "@marketplace/ui";
import {
  CreatorHeader,
  CreatorRail,
} from "../../../components/creator/creator-header";
import { CreatorPosts } from "../../../components/creator/creator-posts";
import { ProductRail } from "../../../components/marketing/product-rail";
import { contentApi, creatorsApi, settled, storesApi } from "../../../lib/api";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ username: string }> };

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { username } = await params;
  try {
    const creator = await creatorsApi.getCreator(username);
    return {
      title: `${creator.name} (@${creator.username})`,
      description:
        creator.bio ?? `See what ${creator.name} makes, and shop their pieces.`,
      openGraph: {
        title: creator.name,
        images: creator.logoUrl ? [creator.logoUrl] : undefined,
      },
    };
  } catch {
    return { title: "Creator" };
  }
}

/**
 * A seller's public profile.
 *
 * The storefront answers "what can I buy here?". This answers "who is this, and
 * what have they made?" — so content leads and the catalogue follows, and the
 * shop is a link rather than a tab.
 *
 * Nothing on this page is ranked or personalised, and it does not pretend to
 * be: the row at the bottom is "Other sellers", not "Suggested for you".
 */
export default async function CreatorProfilePage({ params }: PageProps) {
  const { username } = await params;

  let creator;
  try {
    creator = await creatorsApi.getCreator(username);
  } catch {
    notFound();
  }

  const [posts, products, others] = await Promise.all([
    settled(
      contentApi.listStoreContent(username, 36),
      [] as PublicContentPost[],
      `posts for @${username}`,
    ),
    settled(
      storesApi.listStoreProducts(username),
      [] as ProductCard[],
      `products for @${username}`,
    ),
    settled(creatorsApi.listCreators(8, username), [], "other creators"),
  ]);

  return (
    <div className="page-shell py-10 sm:py-14">
      <CreatorHeader creator={creator} />

      <Separator className="my-10" />

      <section aria-labelledby="creator-posts-heading">
        <h2 id="creator-posts-heading" className="text-sm font-medium">
          Latest from {creator.name}
        </h2>
        <p className="mt-1 text-xs text-neutral-500">
          Tap a post to see what is in it.
        </p>
        <div className="mt-5">
          <CreatorPosts
            posts={posts}
            username={username}
            creatorName={creator.name}
          />
        </div>
      </section>

      {products.length > 0 ? (
        <section className="mt-14" aria-labelledby="creator-products-heading">
          <h2 id="creator-products-heading" className="text-sm font-medium">
            Shop their pieces
          </h2>
          <div className="mt-5">
            <ProductRail products={products} />
          </div>
        </section>
      ) : null}

      {others.length > 0 ? (
        <>
          <Separator className="my-14" />
          <CreatorRail creators={others} title="Other sellers" />
        </>
      ) : null}
    </div>
  );
}
