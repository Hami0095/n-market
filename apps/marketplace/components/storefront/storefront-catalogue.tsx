"use client";

import type {
  Category,
  ProductCard as ProductCardData,
  StoreAppearance,
} from "@marketplace/types";
import { EmptyState, Input, cn } from "@marketplace/ui";
import { AnimatePresence, motion } from "framer-motion";
import { PackageOpen, Search } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { discountPercent, formatMoney } from "../../lib/format";
import { StoreHeading } from "./storefront-shell";

const GRID_COLUMNS: Record<2 | 3 | 4, string> = {
  2: "grid-cols-1 sm:grid-cols-2",
  3: "grid-cols-2 sm:grid-cols-3",
  4: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4",
};

/**
 * A store's catalogue, with in-store search and category navigation.
 *
 * The product tiles are themed versions of the marketplace card — they follow
 * the seller's radius, surface and accent, so the same catalogue data looks
 * like four different shops under the four presets.
 */
export function StorefrontCatalogue({
  products,
  categories,
  appearance,
}: {
  products: ProductCardData[];
  categories: Category[];
  appearance: StoreAppearance;
}) {
  const [term, setTerm] = useState("");
  const [categoryName, setCategoryName] = useState<string | null>(null);

  const visible = useMemo(() => {
    const needle = term.trim().toLowerCase();
    return products.filter((product) => {
      if (needle && !product.name.toLowerCase().includes(needle)) return false;
      if (categoryName && product.categoryName !== categoryName) return false;
      return true;
    });
  }, [products, term, categoryName]);

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <StoreHeading as="h2">Catalogue</StoreHeading>
        <div className="w-full sm:w-64">
          <label className="sr-only" htmlFor="store-search">
            Search this store
          </label>
          <Input
            id="store-search"
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Search this store"
            inputSize="sm"
            className={cn(
              "border-[var(--store-border)] bg-[var(--store-surface)] text-[var(--store-fg)]",
              "placeholder:text-[var(--store-muted)]",
              "rounded-[var(--store-radius)]",
              "focus:border-[var(--store-fg)] focus:ring-0",
            )}
            leading={<Search className="h-4 w-4" aria-hidden="true" />}
          />
        </div>
      </div>

      {categories.length > 0 ? (
        <nav aria-label="Store categories" className="mt-5">
          <ul className="scroll-rail flex gap-2 overflow-x-auto pb-1">
            <li>
              <CategoryChip
                active={categoryName === null}
                onClick={() => setCategoryName(null)}
              >
                All
              </CategoryChip>
            </li>
            {categories.map((category) => (
              <li key={category.id}>
                <CategoryChip
                  active={categoryName === category.name}
                  onClick={() =>
                    setCategoryName(
                      categoryName === category.name ? null : category.name,
                    )
                  }
                >
                  {category.name}
                  <span className="ml-1.5 opacity-60 tabular-nums">
                    {category.productCount}
                  </span>
                </CategoryChip>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      <div className="mt-7">
        {visible.length === 0 ? (
          <EmptyState
            variant="inline"
            icon={<PackageOpen className="h-6 w-6" aria-hidden="true" />}
            title={
              term || categoryName
                ? "Nothing matches that"
                : "This store hasn't listed anything yet"
            }
            description={
              term || categoryName
                ? "Try a different search, or choose another category."
                : "Check back soon — the seller is still setting up."
            }
            className="border-[var(--store-border)] bg-transparent"
          />
        ) : (
          <motion.ul
            layout
            className={cn(
              "grid",
              GRID_COLUMNS[appearance.productGridColumns],
              "motion-safe:transition-[gap] motion-safe:duration-400",
            )}
            style={{ gap: "var(--store-grid-gap)" }}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              {visible.map((product) => (
                <motion.li
                  key={product.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                >
                  <StoreProductTile product={product} />
                </motion.li>
              ))}
            </AnimatePresence>
          </motion.ul>
        )}
      </div>
    </section>
  );
}

function CategoryChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "whitespace-nowrap px-3.5 py-2 text-xs font-medium",
        "rounded-[var(--store-radius)] border",
        "motion-safe:transition-[background-color,border-color,color,border-radius] motion-safe:duration-300",
        active
          ? "border-[var(--store-primary)] bg-[var(--store-primary)] text-[var(--store-primary-fg)]"
          : "border-[var(--store-border)] bg-transparent text-[var(--store-muted)] hover:text-[var(--store-fg)]",
      )}
    >
      {children}
    </button>
  );
}

function StoreProductTile({ product }: { product: ProductCardData }) {
  const discount = discountPercent(product.price, product.compareAtPrice);

  return (
    <Link href={`/product/${product.slug}`} className="group block">
      <div
        className={cn(
          "relative aspect-[4/5] overflow-hidden bg-[var(--store-surface)]",
          "rounded-[var(--store-radius)] shadow-[var(--store-shadow)]",
          "motion-safe:transition-[border-radius,box-shadow] motion-safe:duration-400",
        )}
      >
        {product.imageUrl ? (
          <Image
            src={product.imageUrl}
            alt={product.imageAlt}
            fill
            sizes="(max-width: 640px) 50vw, 25vw"
            className={cn(
              "object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
              "motion-safe:group-hover:scale-105",
              !product.available && "opacity-60",
            )}
          />
        ) : null}

        {discount ? (
          <span
            className="absolute left-2.5 top-2.5 px-2 py-1 text-[0.6875rem] font-medium"
            style={{
              background: "var(--store-primary)",
              color: "var(--store-primary-fg)",
              borderRadius: "calc(var(--store-radius) * 0.6)",
            }}
          >
            {discount}% off
          </span>
        ) : null}

        {!product.available ? (
          <span className="absolute inset-x-0 bottom-0 bg-[var(--store-fg)]/80 py-1.5 text-center text-xs font-medium text-[var(--store-bg)]">
            Sold out
          </span>
        ) : null}
      </div>

      <div className="mt-2.5">
        <h3 className="line-clamp-2 text-sm leading-snug text-[var(--store-fg)]">
          {product.name}
        </h3>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="text-sm font-medium tabular-nums text-[var(--store-fg)]">
            {formatMoney(product.price)}
          </span>
          {product.compareAtPrice ? (
            <span className="text-xs tabular-nums text-[var(--store-muted)] line-through">
              {formatMoney(product.compareAtPrice)}
            </span>
          ) : null}
        </div>
      </div>
    </Link>
  );
}
