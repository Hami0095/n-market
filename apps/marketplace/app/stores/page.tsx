import { EmptyState } from "@marketplace/ui";
import { Store } from "lucide-react";
import type { Metadata } from "next";
import { SearchField } from "../../components/layout/search-field";
import { SectionHeader } from "../../components/marketing/section-header";
import { StoreCard } from "../../components/marketing/store-card";
import { settled, storesApi } from "../../lib/api";

export const metadata: Metadata = {
  title: "Discover stores",
  description:
    "Browse independent storefronts from sellers and Instagram businesses across Pakistan.",
};

export const dynamic = "force-dynamic";

export default async function StoresPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawTerm = params.q;
  const term = (Array.isArray(rawTerm) ? rawTerm[0] : rawTerm) ?? "";

  const page = await settled(
    storesApi.listStores({ q: term || undefined, pageSize: 48 }),
    { items: [], page: 1, pageSize: 0, total: 0, hasMore: false },
    "stores",
  );

  const newStores = page.items.filter((store) => store.isNew);
  const established = page.items.filter((store) => !store.isNew);

  return (
    <div className="page-shell py-10 sm:py-14">
      <header className="max-w-2xl">
        <p className="text-overline font-medium uppercase tracking-[0.14em] text-neutral-400">
          Discover stores
        </p>
        <h1 className="mt-2 text-headline font-medium tracking-tight text-balance">
          Independent brands, each with a store of their own
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-neutral-500 sm:text-base">
          Follow a seller, browse their full catalogue, and order from them
          directly.
        </p>
        <div className="mt-6 max-w-md">
          <SearchField
            expandOnFocus={false}
            defaultValue={term}
            placeholder="Search stores"
          />
        </div>
      </header>

      {page.items.length === 0 ? (
        <EmptyState
          className="mt-12"
          icon={<Store className="h-6 w-6" aria-hidden="true" />}
          title={term ? `No stores match “${term}”` : "No stores to show yet"}
          description={
            term
              ? "Try a shorter search, or browse all stores."
              : "Stores appear here as sellers publish their storefronts."
          }
        />
      ) : (
        <>
          {newStores.length > 0 && !term ? (
            <section className="mt-14">
              <SectionHeader overline="New here" title="Recently opened" />
              <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {newStores.map((store, index) => (
                  <StoreCard
                    key={store.id}
                    store={store}
                    priority={index < 4}
                  />
                ))}
              </div>
            </section>
          ) : null}

          <section className="mt-14">
            {!term ? (
              <SectionHeader overline="All stores" title="Every storefront" />
            ) : null}
            <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {(term ? page.items : established).map((store, index) => (
                <StoreCard key={store.id} store={store} priority={index < 3} />
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
