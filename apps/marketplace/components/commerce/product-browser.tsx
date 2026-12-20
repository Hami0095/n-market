"use client";

import type { Category, ProductSort, StoreCard } from "@marketplace/types";
import {
  Badge,
  Button,
  Drawer,
  DrawerContent,
  DrawerPresence,
  DrawerTrigger,
  EmptyState,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@marketplace/ui";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { PackageOpen, SlidersHorizontal } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { productsApi } from "../../lib/api";
import { pluralize } from "../../lib/format";
import { ProductGrid, ProductGridSkeleton } from "../marketing/product-grid";
import {
  DEFAULT_FILTERS,
  PRICE_BOUNDS,
  ProductFilters,
  SORT_OPTIONS,
  countActiveFilters,
  type FilterState,
} from "./product-filters";

/**
 * Interactive catalogue browser.
 *
 * Filter state is mirrored into the URL so a filtered view can be shared,
 * bookmarked and restored with the browser's back button. `keepPreviousData`
 * keeps the current results on screen while the next page loads, so applying a
 * filter fades between result sets instead of flashing a skeleton.
 */
export function ProductBrowser({
  categories,
  stores,
  initialQuery = "",
}: {
  categories: Category[];
  stores: StoreCard[];
  initialQuery?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const filters = useMemo<FilterState>(() => {
    const category = searchParams.get("category");
    const storeParam = searchParams.get("store");
    const min = Number(searchParams.get("minPrice"));
    const max = Number(searchParams.get("maxPrice"));
    const sort = searchParams.get("sort") as ProductSort | null;

    return {
      categorySlug: category,
      storeUsernames: storeParam ? storeParam.split(",").filter(Boolean) : [],
      priceRange: [
        Number.isFinite(min) && min > 0 ? min : PRICE_BOUNDS[0],
        Number.isFinite(max) && max > 0 ? max : PRICE_BOUNDS[1],
      ],
      inStockOnly: searchParams.get("inStock") === "true",
      sort:
        sort && SORT_OPTIONS.some((option) => option.value === sort)
          ? sort
          : DEFAULT_FILTERS.sort,
    };
  }, [searchParams]);

  const term = searchParams.get("q") ?? initialQuery;

  const applyFilters = useCallback(
    (next: FilterState) => {
      const params = new URLSearchParams();
      if (term) params.set("q", term);
      if (next.categorySlug) params.set("category", next.categorySlug);
      if (next.storeUsernames.length) {
        params.set("store", next.storeUsernames.join(","));
      }
      if (next.priceRange[0] !== PRICE_BOUNDS[0]) {
        params.set("minPrice", String(next.priceRange[0]));
      }
      if (next.priceRange[1] !== PRICE_BOUNDS[1]) {
        params.set("maxPrice", String(next.priceRange[1]));
      }
      if (next.inStockOnly) params.set("inStock", "true");
      if (next.sort !== DEFAULT_FILTERS.sort) params.set("sort", next.sort);

      // `scroll: false` keeps the customer's place in the grid when they
      // tweak a filter partway down the page.
      router.replace(`?${params.toString()}`, { scroll: false });
    },
    [router, term],
  );

  const query = useQuery({
    queryKey: ["products", term, filters],
    placeholderData: keepPreviousData,
    queryFn: () =>
      productsApi.listProducts({
        q: term || undefined,
        categorySlug: filters.categorySlug ?? undefined,
        // The API accepts one store at a time; send the first and filter the
        // rest client-side until multi-store filtering is supported.
        storeUsername: filters.storeUsernames[0],
        minPrice:
          filters.priceRange[0] === PRICE_BOUNDS[0]
            ? undefined
            : filters.priceRange[0],
        maxPrice:
          filters.priceRange[1] === PRICE_BOUNDS[1]
            ? undefined
            : filters.priceRange[1],
        inStockOnly: filters.inStockOnly || undefined,
        sort: filters.sort,
        pageSize: 24,
      }),
  });

  const items = useMemo(() => {
    const result = query.data?.items ?? [];
    if (filters.storeUsernames.length <= 1) return result;
    return result.filter((product) =>
      filters.storeUsernames.includes(product.store.username),
    );
  }, [query.data, filters.storeUsernames]);

  const activeCount = countActiveFilters(filters);

  return (
    <div className="grid gap-8 lg:grid-cols-[16rem_1fr] lg:gap-10">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block">
        <div className="sticky top-24">
          <ProductFilters
            categories={categories}
            stores={stores}
            value={filters}
            onChange={applyFilters}
          />
        </div>
      </aside>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p
            className="text-sm text-neutral-500 tabular-nums"
            aria-live="polite"
          >
            {query.isPending
              ? "Loading…"
              : pluralize(query.data?.total ?? items.length, "product")}
            {term ? ` for “${term}”` : ""}
          </p>

          <div className="flex items-center gap-2">
            {/* Mobile filter drawer */}
            <Drawer open={filtersOpen} onOpenChange={setFiltersOpen}>
              <DrawerTrigger asChild>
                <Button variant="outline" size="sm" className="lg:hidden">
                  <SlidersHorizontal
                    className="h-3.5 w-3.5"
                    aria-hidden="true"
                  />
                  Filters
                  {activeCount > 0 ? (
                    <Badge variant="ink" size="sm">
                      {activeCount}
                    </Badge>
                  ) : null}
                </Button>
              </DrawerTrigger>
              <DrawerPresence open={filtersOpen}>
                <DrawerContent
                  side="bottom"
                  title="Filters"
                  hideHeader
                  className="max-h-[88dvh]"
                  footer={
                    <Button block onClick={() => setFiltersOpen(false)}>
                      Show{" "}
                      {pluralize(query.data?.total ?? items.length, "result")}
                    </Button>
                  }
                >
                  <ProductFilters
                    categories={categories}
                    stores={stores}
                    value={filters}
                    onChange={applyFilters}
                  />
                </DrawerContent>
              </DrawerPresence>
            </Drawer>

            <Select
              value={filters.sort}
              onValueChange={(next) =>
                applyFilters({ ...filters, sort: next as ProductSort })
              }
            >
              <SelectTrigger
                size="sm"
                className="w-44"
                aria-label="Sort products"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SORT_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="mt-7">
          {query.isPending ? (
            <ProductGridSkeleton count={12} columns={3} />
          ) : query.isError ? (
            <EmptyState
              icon={<PackageOpen className="h-6 w-6" aria-hidden="true" />}
              title="We couldn't load products"
              description="The catalogue service didn't respond. This is a connection problem on our side, not something you did."
              action={
                <Button
                  onClick={() => query.refetch()}
                  loading={query.isFetching}
                >
                  Try again
                </Button>
              }
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={<PackageOpen className="h-6 w-6" aria-hidden="true" />}
              title="Nothing matches those filters"
              description={
                term
                  ? `We couldn't find anything for “${term}”. Try a shorter search, or clear a filter or two.`
                  : "Try widening your price range or clearing a filter."
              }
              action={
                activeCount > 0 ? (
                  <Button
                    variant="outline"
                    onClick={() =>
                      applyFilters({ ...DEFAULT_FILTERS, sort: filters.sort })
                    }
                  >
                    Clear all filters
                  </Button>
                ) : null
              }
            />
          ) : (
            <div
              className={
                query.isFetching
                  ? "opacity-60 transition-opacity duration-200"
                  : ""
              }
            >
              <ProductGrid products={items} columns={3} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
