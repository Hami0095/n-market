"use client";

import type { Category, ProductSort, StoreCard } from "@marketplace/types";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Button,
  CheckboxField,
  Separator,
  Slider,
  SwitchRow,
  cn,
} from "@marketplace/ui";
import { formatMoney } from "../../lib/format";
import { pkr } from "../../lib/format";

export type FilterState = {
  categorySlug: string | null;
  storeUsernames: string[];
  priceRange: [number, number];
  inStockOnly: boolean;
  sort: ProductSort;
};

export const PRICE_BOUNDS: [number, number] = [0, 25000];

export const DEFAULT_FILTERS: FilterState = {
  categorySlug: null,
  storeUsernames: [],
  priceRange: PRICE_BOUNDS,
  inStockOnly: false,
  sort: "NEWEST",
};

export const SORT_OPTIONS: Array<{ value: ProductSort; label: string }> = [
  { value: "NEWEST", label: "Newest" },
  { value: "POPULAR", label: "Most popular" },
  { value: "PRICE_ASC", label: "Price: low to high" },
  { value: "PRICE_DESC", label: "Price: high to low" },
];

/** Counts the filters a customer has actually changed, for the mobile badge. */
export function countActiveFilters(filters: FilterState): number {
  let count = 0;
  if (filters.categorySlug) count += 1;
  count += filters.storeUsernames.length;
  if (
    filters.priceRange[0] !== PRICE_BOUNDS[0] ||
    filters.priceRange[1] !== PRICE_BOUNDS[1]
  ) {
    count += 1;
  }
  if (filters.inStockOnly) count += 1;
  return count;
}

/**
 * Filter panel. The same component serves the desktop sidebar and the mobile
 * filter drawer, so the two can never drift apart.
 */
export function ProductFilters({
  categories,
  stores,
  value,
  onChange,
  className,
}: {
  categories: Category[];
  stores: StoreCard[];
  value: FilterState;
  onChange: (next: FilterState) => void;
  className?: string;
}) {
  const activeCount = countActiveFilters(value);

  function patch(partial: Partial<FilterState>) {
    onChange({ ...value, ...partial });
  }

  return (
    <div className={cn("flex flex-col", className)}>
      <div className="flex items-center justify-between gap-3 px-5 py-4 lg:px-0 lg:pt-0">
        <h2 className="text-sm font-medium">Filters</h2>
        {activeCount > 0 ? (
          <Button
            variant="link"
            size="sm"
            className="h-auto p-0 text-xs"
            onClick={() => onChange({ ...DEFAULT_FILTERS, sort: value.sort })}
          >
            Clear all
          </Button>
        ) : null}
      </div>

      <Separator className="lg:hidden" />

      <div className="px-5 lg:px-0">
        <Accordion
          type="multiple"
          defaultValue={["category", "price", "store", "availability"]}
        >
          <AccordionItem value="category">
            <AccordionTrigger>Category</AccordionTrigger>
            <AccordionContent>
              <div className="flex flex-col gap-2.5">
                <CheckboxField
                  label="All categories"
                  checked={value.categorySlug === null}
                  onCheckedChange={() => patch({ categorySlug: null })}
                />
                {categories.map((category) => (
                  <CheckboxField
                    key={category.id}
                    label={`${category.name} (${category.productCount})`}
                    checked={value.categorySlug === category.slug}
                    onCheckedChange={(checked) =>
                      patch({ categorySlug: checked ? category.slug : null })
                    }
                  />
                ))}
              </div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="price">
            <AccordionTrigger>Price</AccordionTrigger>
            <AccordionContent>
              <div className="pt-1">
                <Slider
                  min={PRICE_BOUNDS[0]}
                  max={PRICE_BOUNDS[1]}
                  step={250}
                  value={value.priceRange}
                  onValueChange={(next) =>
                    patch({
                      priceRange: [next[0] ?? 0, next[1] ?? PRICE_BOUNDS[1]],
                    })
                  }
                  aria-label="Price range"
                />
                <div className="mt-3 flex items-center justify-between text-xs text-neutral-600 tabular-nums">
                  <span>{formatMoney(pkr(value.priceRange[0]))}</span>
                  <span>
                    {value.priceRange[1] >= PRICE_BOUNDS[1]
                      ? `${formatMoney(pkr(PRICE_BOUNDS[1]))}+`
                      : formatMoney(pkr(value.priceRange[1]))}
                  </span>
                </div>
              </div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="store">
            <AccordionTrigger>Store</AccordionTrigger>
            <AccordionContent>
              <div className="flex max-h-56 flex-col gap-2.5 overflow-y-auto pr-1">
                {stores.map((store) => (
                  <CheckboxField
                    key={store.id}
                    label={store.name}
                    checked={value.storeUsernames.includes(store.username)}
                    onCheckedChange={(checked) =>
                      patch({
                        storeUsernames: checked
                          ? [...value.storeUsernames, store.username]
                          : value.storeUsernames.filter(
                              (entry) => entry !== store.username,
                            ),
                      })
                    }
                  />
                ))}
              </div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="availability" className="border-b-0">
            <AccordionTrigger>Availability</AccordionTrigger>
            <AccordionContent>
              <SwitchRow
                label="In stock only"
                description="Hide items the seller has sold out of."
                checked={value.inStockOnly}
                onCheckedChange={(checked) => patch({ inStockOnly: checked })}
              />
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>
    </div>
  );
}
