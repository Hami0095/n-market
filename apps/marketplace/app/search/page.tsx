import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductBrowser } from "../../components/commerce/product-browser";
import { SearchField } from "../../components/layout/search-field";
import { ProductGridSkeleton } from "../../components/marketing/product-grid";
import { StoreCard } from "../../components/marketing/store-card";
import { productsApi, settled, storesApi } from "../../lib/api";

export const metadata: Metadata = {
  title: "Search",
  description: "Search products and stores across the marketplace.",
};

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawTerm = params.q;
  const term = (Array.isArray(rawTerm) ? rawTerm[0] : rawTerm) ?? "";

  const [categories, allStores, matchingStores] = await Promise.all([
    settled(productsApi.listCategories(), [], "categories"),
    settled(
      storesApi.listStores({ pageSize: 50 }),
      { items: [], page: 1, pageSize: 0, total: 0, hasMore: false },
      "stores",
    ),
    term
      ? settled(
          storesApi.listStores({ q: term, pageSize: 4 }),
          { items: [], page: 1, pageSize: 0, total: 0, hasMore: false },
          "store search",
        )
      : Promise.resolve({
          items: [],
          page: 1,
          pageSize: 0,
          total: 0,
          hasMore: false,
        }),
  ]);

  return (
    <div className="page-shell py-10 sm:py-14">
      <header className="max-w-2xl">
        <h1 className="text-headline font-medium tracking-tight">
          {term ? `Results for “${term}”` : "Search"}
        </h1>
        <div className="mt-5">
          <SearchField expandOnFocus={false} defaultValue={term} size="lg" />
        </div>
      </header>

      {matchingStores.items.length > 0 ? (
        <section className="mt-12">
          <h2 className="text-overline font-medium uppercase tracking-[0.14em] text-neutral-400">
            Stores
          </h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {matchingStores.items.map((store) => (
              <StoreCard key={store.id} store={store} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="mt-12">
        <h2 className="text-overline font-medium uppercase tracking-[0.14em] text-neutral-400">
          Products
        </h2>
        <div className="mt-5">
          <Suspense fallback={<ProductGridSkeleton count={9} columns={3} />}>
            <ProductBrowser
              categories={categories}
              stores={allStores.items}
              initialQuery={term}
            />
          </Suspense>
        </div>
      </section>
    </div>
  );
}
