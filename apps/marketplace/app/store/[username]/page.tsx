import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type {
  ProductCard,
  PublicContentPost,
  StorefrontConfig,
} from "@marketplace/types";
import {
  StoreFooter,
  StoreHeader,
  StorefrontRoot,
  StorefrontSectionView,
  StoreContainer,
  type SectionData,
  type StorefrontProduct,
} from "@marketplace/ui";
import { StorefrontCatalogue } from "../../../components/storefront/storefront-catalogue";
import { FollowButton } from "../../../components/storefront/follow-button";
import { StorefrontContent } from "../../../components/storefront/storefront-content";
import { StorefrontHeader } from "../../../components/storefront/storefront-header";
import { StorefrontInfo } from "../../../components/storefront/storefront-info";
import { StorefrontShell } from "../../../components/storefront/storefront-shell";
import { contentApi, followsApi, settled, storesApi } from "../../../lib/api";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ username: string }> };

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { username } = await params;
  try {
    const store = await storesApi.getStore(username);
    return {
      title: store.name,
      description:
        store.bio ?? `Shop ${store.name} directly on the marketplace.`,
      openGraph: {
        title: store.name,
        images: store.coverImageUrl ? [store.coverImageUrl] : undefined,
      },
    };
  } catch {
    return { title: "Store" };
  }
}

function toStorefrontProduct(product: ProductCard): StorefrontProduct {
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    imageUrl: product.imageUrl,
    price: product.price,
    compareAtPrice: product.compareAtPrice,
  };
}

/**
 * A seller's public storefront.
 *
 * Reads as an independent brand site rather than a marketplace listing: the
 * seller's theme, colours, type and layout govern everything below the
 * platform header. One route renders every store — appearance is data.
 *
 * Two rendering paths, deliberately:
 *
 *   - A store with a PUBLISHED storefront configuration renders through the
 *     shared theme engine: header composition, section order and card
 *     treatment all come from `published`. The draft is never read here, so
 *     work in progress in the brand studio cannot reach a customer.
 *   - A store that has never published renders the plain catalogue it has
 *     always rendered. A seller who has not configured a homepage still has a
 *     working shop rather than an empty themed shell.
 */
export default async function StorefrontPage({ params }: PageProps) {
  const { username } = await params;

  let store;
  try {
    store = await storesApi.getStore(username);
  } catch {
    notFound();
  }

  const [products, published, content, followers] = await Promise.all([
    settled(
      storesApi.listStoreProducts(username),
      [] as ProductCard[],
      `products for @${username}`,
    ),
    storesApi.getPublishedStorefront(username),
    // Content is a section, not the page: if it cannot be read the storefront
    // still renders its catalogue rather than failing.
    settled(
      contentApi.listStoreContent(username),
      [] as PublicContentPost[],
      `content for @${username}`,
    ),
    // The count falls back to zero rather than to an invented figure, and the
    // button still works: it reads the real state once it mounts.
    settled(
      followsApi.getFollowerCount(username),
      { followerCount: 0 },
      `follower count for @${username}`,
    ),
  ]);

  if (published) {
    return (
      <PublishedStorefront
        config={published}
        store={store}
        products={products}
        content={content}
        followerCount={followers.followerCount}
      />
    );
  }

  return (
    <StorefrontShell appearance={store.appearance} className="pb-20">
      <StorefrontHeader store={store} followerCount={followers.followerCount} />

      <div
        className="page-shell flex flex-col"
        style={{
          gap: "var(--store-section-gap)",
          paddingTop: "var(--store-section-gap)",
        }}
      >
        <StorefrontContent posts={content} storeName={store.name} />
        <StorefrontCatalogue
          products={products}
          categories={store.categories}
          appearance={store.appearance}
        />
        <StorefrontInfo store={store} />
      </div>
    </StorefrontShell>
  );
}

function PublishedStorefront({
  config,
  store,
  products,
  content,
  followerCount,
}: {
  config: StorefrontConfig;
  store: Awaited<ReturnType<typeof storesApi.getStore>>;
  products: ProductCard[];
  content: PublicContentPost[];
  followerCount: number;
}) {
  const { theme, homepage } = config;
  const cards = products.map(toStorefrontProduct);

  const data: SectionData = {
    products: cards,
    // Until the API ranks a store's catalogue, "new arrivals" is the order the
    // API returned and "best sellers" is deliberately empty rather than a
    // guess — a section with nothing to show renders nothing.
    newArrivals: cards,
    bestSellers: [],
    categories: store.categories.map((category) => ({
      id: category.id,
      name: category.name,
      slug: category.slug,
    })),
    storeName: store.name,
    storeBio: store.bio,
    coverImageUrl: store.coverImageUrl,
    productHref: (slug) => `/product/${slug}`,
    categoryHref: (slug) => `/store/${store.username}?category=${slug}`,
  };

  const sections = homepage.sections.filter((section) => section.enabled);

  return (
    <StorefrontRoot theme={theme} className="pb-4">
      <StoreHeader
        theme={theme}
        name={store.name}
        logoUrl={store.logoUrl}
        tagline={store.bio}
        links={[
          { label: "Shop", href: `/store/${store.username}` },
          ...store.categories.slice(0, 4).map((category) => ({
            label: category.name,
            href: `/store/${store.username}?category=${category.slug}`,
          })),
        ]}
      />

      <StoreContainer preset={theme.preset} className="mt-6">
        <FollowButton
          username={store.username}
          storeName={store.name}
          initialFollowerCount={followerCount}
        />
      </StoreContainer>

      <div
        className="flex flex-col"
        style={{ gap: "var(--store-section-gap)" }}
      >
        {sections.map((section, index) => (
          <StorefrontSectionView
            key={section.id}
            section={section}
            theme={theme}
            data={data}
            first={index === 0}
          />
        ))}
      </div>

      {content.length > 0 ? (
        <StoreContainer preset={theme.preset} className="mt-12">
          <StorefrontContent posts={content} storeName={store.name} />
        </StoreContainer>
      ) : null}

      <StoreContainer preset={theme.preset} className="mt-12">
        <StorefrontInfo store={store} />
      </StoreContainer>

      <StoreFooter theme={theme} name={store.name}>
        <span style={{ color: "var(--store-muted)" }}>
          Sold on the marketplace
        </span>
      </StoreFooter>
    </StorefrontRoot>
  );
}
