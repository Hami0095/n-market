import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type {
  CreatorProfile,
  ProductCard,
  PublicContentPost,
  StorefrontConfig,
} from "@marketplace/types";
import {
  Separator,
  StoreFooter,
  StoreHeader,
  StorefrontRoot,
  StorefrontSectionView,
  StoreContainer,
  type SectionData,
  type StorefrontProduct,
} from "@marketplace/ui";
import { CreatorIdentity } from "../../../components/creator/creator-identity";
import { CreatorPosts } from "../../../components/creator/creator-posts";
import { CreatorRail } from "../../../components/creator/creator-rail";
import { StorefrontCatalogue } from "../../../components/storefront/storefront-catalogue";
import { StorefrontHeader } from "../../../components/storefront/storefront-header";
import { StorefrontInfo } from "../../../components/storefront/storefront-info";
import { StorefrontShell } from "../../../components/storefront/storefront-shell";
import { contentApi, creatorsApi, settled, storesApi } from "../../../lib/api";
import { displayedBranding } from "../../../lib/store-presentation";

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
 * A creator's page — which is their shop.
 *
 * There is one seller row behind this, so there is one public surface in front
 * of it: identity, posts and catalogue on the same page. `/store/<handle>`
 * redirects here and exists only so older links keep working.
 *
 * It reads as the seller's own site rather than a marketplace listing: their
 * theme, colours, type and layout govern everything below the platform header.
 * One route renders every creator — appearance is data.
 *
 * Two rendering paths, deliberately:
 *
 *   - A seller with a PUBLISHED storefront configuration renders through the
 *     shared theme engine: header composition, section order and card
 *     treatment all come from `published`. The draft is never read here, so
 *     work in progress in the brand studio cannot reach a customer.
 *   - A seller who has never published renders the plain layout. Someone who
 *     has not configured a homepage still has a working page rather than an
 *     empty themed shell.
 *
 * Nothing here is ranked or personalised, and it does not pretend to be: the
 * row at the bottom is "Other sellers", not "Suggested for you".
 */
export default async function CreatorPage({ params }: PageProps) {
  const { username } = await params;

  // Identity and shop are one record read two ways: the creator view carries
  // the counts and the verified mark, the store view the theme and catalogue.
  // If the creator cannot be read there is no page to render.
  let creator: CreatorProfile;
  let store: Awaited<ReturnType<typeof storesApi.getStore>>;
  try {
    [creator, store] = await Promise.all([
      creatorsApi.getCreator(username),
      storesApi.getStore(username),
    ]);
  } catch {
    notFound();
  }

  const [posts, products, published, others] = await Promise.all([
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
    storesApi.getPublishedStorefront(username),
    settled(creatorsApi.listCreators(8, username), [], "other creators"),
  ]);

  if (published) {
    return (
      <PublishedCreatorPage
        config={published}
        creator={creator}
        store={store}
        products={products}
        posts={posts}
        others={others}
      />
    );
  }

  return (
    <StorefrontShell appearance={store.appearance} className="pb-20">
      <StorefrontHeader store={store} creator={creator} />

      <div
        className="page-shell flex flex-col"
        style={{
          gap: "var(--store-section-gap)",
          paddingTop: "var(--store-section-gap)",
        }}
      >
        <PostsSection posts={posts} username={username} creator={creator} />
        <StorefrontCatalogue
          products={products}
          categories={store.categories}
          appearance={store.appearance}
        />
        <StorefrontInfo store={store} />
        {others.length > 0 ? (
          <CreatorRail creators={others} title="Other sellers" />
        ) : null}
      </div>
    </StorefrontShell>
  );
}

/**
 * The posts grid, with its own heading.
 *
 * Every tile links to the post's own page rather than opening a dialog: a post
 * here has a URL the seller can send to a customer and a page a search engine
 * can read.
 */
function PostsSection({
  posts,
  username,
  creator,
}: {
  posts: PublicContentPost[];
  username: string;
  creator: CreatorProfile;
}) {
  return (
    <section aria-labelledby="creator-posts-heading">
      <h2
        id="creator-posts-heading"
        className="text-sm font-medium"
        style={{ color: "var(--store-fg)" }}
      >
        Latest from {creator.name}
      </h2>
      <p className="mt-1 text-xs" style={{ color: "var(--store-muted)" }}>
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
  );
}

function PublishedCreatorPage({
  config,
  creator,
  store,
  products,
  posts,
  others,
}: {
  config: StorefrontConfig;
  creator: CreatorProfile;
  store: Awaited<ReturnType<typeof storesApi.getStore>>;
  products: ProductCard[];
  posts: PublicContentPost[];
  others: Array<{
    id: string;
    name: string;
    username: string;
    logoUrl: string | null;
    postCount: number;
  }>;
}) {
  const { theme, homepage } = config;
  const cards = products.map(toStorefrontProduct);

  // The seller's choice about showing their Instagram photo and bio, applied
  // where the page renders rather than in what is stored.
  const branding = displayedBranding(store);

  const data: SectionData = {
    products: cards,
    // Until the API ranks a seller's catalogue, "new arrivals" is the order the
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
    storeBio: branding.bio,
    coverImageUrl: store.coverImageUrl,
    productHref: (slug) => `/product/${slug}`,
    categoryHref: (slug) => `/creator/${store.username}?category=${slug}`,
  };

  const sections = homepage.sections.filter((section) => section.enabled);

  return (
    <StorefrontRoot theme={theme} className="pb-4">
      <StoreHeader
        theme={theme}
        name={store.name}
        logoUrl={branding.avatarUrl}
        tagline={branding.bio}
        links={[
          { label: "Shop", href: `/creator/${store.username}` },
          ...store.categories.slice(0, 4).map((category) => ({
            label: category.name,
            href: `/creator/${store.username}?category=${category.slug}`,
          })),
        ]}
      />

      <StoreContainer preset={theme.preset} className="mt-6">
        {/* The themed header shows the bio as a tagline. When those words came
            from Instagram rather than from the seller's own shop description,
            the page says so — presenting another platform's copy as the shop's
            own is the quiet kind of dishonest. */}
        {branding.bioFromInstagram && branding.instagramUsername ? (
          <p className="mb-3 text-xs" style={{ color: "var(--store-muted)" }}>
            Bio from @{branding.instagramUsername} on Instagram
          </p>
        ) : null}
        <CreatorIdentity creator={creator} />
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

      <StoreContainer preset={theme.preset} className="mt-12">
        <PostsSection
          posts={posts}
          username={store.username}
          creator={creator}
        />
      </StoreContainer>

      <StoreContainer preset={theme.preset} className="mt-12">
        <StorefrontInfo store={store} />
      </StoreContainer>

      {others.length > 0 ? (
        <StoreContainer preset={theme.preset} className="mt-12">
          <Separator className="mb-12" />
          <CreatorRail creators={others} title="Other sellers" />
        </StoreContainer>
      ) : null}

      <StoreFooter theme={theme} name={store.name}>
        <span style={{ color: "var(--store-muted)" }}>
          Sold on the marketplace
        </span>
      </StoreFooter>
    </StorefrontRoot>
  );
}
