import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StorefrontCatalogue } from "../../../components/storefront/storefront-catalogue";
import { StorefrontHeader } from "../../../components/storefront/storefront-header";
import { StorefrontInfo } from "../../../components/storefront/storefront-info";
import { StorefrontShell } from "../../../components/storefront/storefront-shell";
import { settled, storesApi } from "../../../lib/api";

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

/**
 * A seller's public storefront.
 *
 * Reads as an independent brand site rather than a marketplace listing: the
 * seller's theme, colours, type and layout govern everything below the
 * platform header. One route renders every store — appearance is data.
 */
export default async function StorefrontPage({ params }: PageProps) {
  const { username } = await params;

  let store;
  try {
    store = await storesApi.getStore(username);
  } catch {
    notFound();
  }

  const products = await settled(
    storesApi.listStoreProducts(username),
    [],
    `products for @${username}`,
  );

  return (
    <StorefrontShell appearance={store.appearance} className="pb-20">
      <StorefrontHeader store={store} />

      <div
        className="page-shell flex flex-col"
        style={{
          gap: "var(--store-section-gap)",
          paddingTop: "var(--store-section-gap)",
        }}
      >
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
