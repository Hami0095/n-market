import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductBrowser } from "../../components/commerce/product-browser";
import { ProductGridSkeleton } from "../../components/marketing/product-grid";
import { productsApi, settled, storesApi } from "../../lib/api";

export const metadata: Metadata = {
  title: "Explore products",
  description:
    "Browse every product on the marketplace, from independent Pakistani sellers.",
};

/** Catalogue is live data, so this page is rendered per request. */
export const dynamic = "force-dynamic";

export default async function ProductsPage() {
  const [categories, storePage] = await Promise.all([
    settled(productsApi.listCategories(), [], "categories"),
    settled(
      storesApi.listStores({ pageSize: 50 }),
      { items: [], page: 1, pageSize: 0, total: 0, hasMore: false },
      "stores",
    ),
  ]);

  return (
    <div className="page-shell py-10 sm:py-14">
      <header className="max-w-2xl">
        <p className="text-overline font-medium uppercase tracking-[0.14em] text-neutral-400">
          Explore
        </p>
        <h1 className="mt-2 text-headline font-medium tracking-tight">
          Everything on the marketplace
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-neutral-500 sm:text-base">
          Filter by category, price and store. Every item ships directly from
          the seller who made it.
        </p>
      </header>

      <div className="mt-10">
        {/* useSearchParams in ProductBrowser requires a Suspense boundary. */}
        <Suspense fallback={<ProductGridSkeleton count={12} columns={3} />}>
          <ProductBrowser categories={categories} stores={storePage.items} />
        </Suspense>
      </div>
    </div>
  );
}
