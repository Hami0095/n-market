import type {
  StorefrontSection,
  StorefrontThemeConfig,
} from "@marketplace/types";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "../lib/cn";
import { formatMoney } from "../lib/format";
import {
  StoreButton,
  StoreContainer,
  StoreHeading,
  StoreSection,
} from "./storefront-chrome";

/**
 * Homepage sections.
 *
 * Server components with no client JavaScript. Images below the first section
 * are lazy-loaded and every image frame has a fixed aspect ratio, so the page
 * does not shift as they arrive.
 */

export type StorefrontProduct = {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  price: { amount: string; currency: "PKR" };
  compareAtPrice?: { amount: string; currency: "PKR" } | null;
};

export type StorefrontCategory = { id: string; name: string; slug: string };

export type SectionData = {
  products: StorefrontProduct[];
  newArrivals: StorefrontProduct[];
  bestSellers: StorefrontProduct[];
  categories: StorefrontCategory[];
  storeName: string;
  storeBio: string | null;
  coverImageUrl: string | null;
  productHref: (slug: string) => string;
  categoryHref: (slug: string) => string;
};

/**
 * Product card.
 *
 * Three distinct treatments: QUIET puts text under a bare image, FRAMED wraps
 * the card in the preset's surface and border, OVERLAY lays the name over the
 * image. Each changes the card's structure, not just its colour.
 */
export function StoreProductCard({
  product,
  theme,
  href,
  priority,
}: {
  product: StorefrontProduct;
  theme: StorefrontThemeConfig;
  href: string;
  priority?: boolean;
}) {
  const image = (
    <div
      className="relative w-full overflow-hidden"
      style={{
        aspectRatio: "var(--store-image-ratio)",
        borderRadius: "var(--store-card-radius)",
        background: "var(--store-surface)",
      }}
    >
      {product.imageUrl ? (
        <img
          src={product.imageUrl}
          alt={product.name}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03] motion-reduce:transition-none motion-reduce:hover:scale-100"
        />
      ) : null}
    </div>
  );

  const price = (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <span className="text-sm font-bold tabular-nums">{formatMoney(product.price)}</span>
      {product.compareAtPrice ? (
        <span
          className="text-xs line-through tabular-nums"
          style={{ color: "var(--store-muted)" }}
        >
          {formatMoney(product.compareAtPrice)}
        </span>
      ) : null}
    </div>
  );

  if (theme.productCard === "OVERLAY") {
    return (
      <a href={href} className="group relative block min-w-0">
        {image}
        <div
          className="absolute inset-x-0 bottom-0 px-4 pb-4 pt-12"
          style={{
            background:
              "linear-gradient(to top, rgb(37 19 55 / 0.92), transparent)",
            borderRadius:
              "0 0 var(--store-card-radius) var(--store-card-radius)",
          }}
        >
          <p className="truncate text-base font-bold tracking-tight text-canvas">
            {product.name}
          </p>
          <p className="text-xs tabular-nums text-canvas/85">
            {formatMoney(product.price)}
          </p>
        </div>
      </a>
    );
  }

  if (theme.productCard === "FRAMED") {
    return (
      <a
        href={href}
        className="group block min-w-0 transition-transform motion-safe:hover:-translate-y-1"
        style={{
          background: "var(--store-surface)",
          color: "var(--store-surface-fg)",
          border: "var(--store-border-width) solid var(--store-border)",
          borderRadius: "var(--store-card-radius)",
          padding: "var(--store-card-padding)",
          boxShadow: "var(--store-shadow)",
        }}
      >
        {image}
        <div className="mt-3 space-y-1">
          <p className="truncate text-base font-bold tracking-tight">{product.name}</p>
          {price}
        </div>
      </a>
    );
  }

  return (
    <a href={href} className="group block min-w-0 transition-transform motion-safe:hover:-translate-y-1">
      {image}
      <div className="mt-3 space-y-1">
        <p className="truncate text-base font-bold tracking-tight">{product.name}</p>
        {price}
      </div>
    </a>
  );
}

function ProductGrid({
  products,
  theme,
  productHref,
  priority,
}: {
  products: StorefrontProduct[];
  theme: StorefrontThemeConfig;
  productHref: (slug: string) => string;
  priority?: boolean;
}) {
  if (products.length === 0) return null;
  return (
    <div
      className="tr-store-products grid grid-cols-2"
      style={{
        gap: "var(--store-grid-gap)",
        gridTemplateColumns: `repeat(var(--store-columns), minmax(0, 1fr))`,
      }}
    >
      {products.map((product, index) => (
        <StoreProductCard
          key={product.id}
          product={product}
          theme={theme}
          href={productHref(product.slug)}
          priority={priority && index < 4}
        />
      ))}
    </div>
  );
}

function SectionHeading({
  heading,
  subheading,
}: {
  heading?: string;
  subheading?: string;
}) {
  if (!heading && !subheading) return null;
  return (
    <div className="mb-5">
      {heading ? <StoreHeading level={2}>{heading}</StoreHeading> : null}
      {subheading ? (
        <p className="mt-1.5 text-sm" style={{ color: "var(--store-muted)" }}>
          {subheading}
        </p>
      ) : null}
    </div>
  );
}

/** Renders one section. Returns null when a section has nothing to show. */
export function StorefrontSectionView({
  section,
  theme,
  data,
  first,
}: {
  section: StorefrontSection;
  theme: StorefrontThemeConfig;
  data: SectionData;
  first?: boolean;
}): ReactNode {
  if (!section.enabled) return null;
  const { content } = section;

  switch (section.kind) {
    case "HERO": {
      const image = content.imageUrl ?? data.coverImageUrl;
      return (
        <section>
          <div
            className="tr-store-cover relative w-full overflow-hidden"
            style={{
              aspectRatio:
                theme.preset === "STREETWEAR_BOLD" ? "16 / 9" : "21 / 9",
              background: "var(--store-surface)",
            }}
          >
            {image ? (
              <img
                src={image}
                alt=""
                loading="eager"
                fetchPriority="high"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover"
              />
            ) : null}
            {image ? (
              <div
                aria-hidden="true"
                className="absolute inset-0"
                style={{ background: "linear-gradient(100deg, rgb(37 19 55 / 0.85), rgb(37 19 55 / 0.12))" }}
              />
            ) : null}
            <div className="relative flex min-h-full items-center py-10">
              <StoreContainer preset={theme.preset}>
                <div className="tr-store-title max-w-2xl">
                  <StoreHeading
                    level={first ? 1 : 2}
                    display
                    className={image ? "text-canvas" : undefined}
                  >
                    {content.heading || data.storeName}
                  </StoreHeading>
                  {content.subheading ? (
                    <p
                      className={cn("mt-3 max-w-lg text-sm sm:text-base")}
                      style={{
                        color: image
                          ? "var(--color-canvas)"
                          : "var(--store-muted)",
                      }}
                    >
                      {content.subheading}
                    </p>
                  ) : null}
                  {content.ctaLabel ? (
                    <div className="mt-6">
                      <StoreButton
                        href={content.ctaHref ?? "/"}
                        buttonStyle={theme.button}
                        variant={image ? "accent" : "primary"}
                      >
                        {content.ctaLabel}
                      </StoreButton>
                    </div>
                  ) : null}
                </div>
              </StoreContainer>
            </div>
          </div>
        </section>
      );
    }

    case "PROMO": {
      if (!content.heading && !content.body) return null;
      return (
        <StoreSection>
          <StoreContainer preset={theme.preset}>
            <div
              className="flex flex-wrap items-center justify-between gap-5 px-6 py-8"
              style={{
                background: "var(--store-accent)",
                color: "var(--store-on-accent)",
                borderRadius: "var(--store-card-radius)",
              }}
            >
              <div className="max-w-xl">
                {content.heading ? (
                  <StoreHeading level={2}>{content.heading}</StoreHeading>
                ) : null}
                {content.body ? (
                  <p className="mt-1.5 text-sm opacity-90">{content.body}</p>
                ) : null}
              </div>
              {content.ctaLabel ? (
                <a
                  href={content.ctaHref ?? "/"}
                  className="inline-flex items-center px-5 py-2.5 text-base font-bold tracking-tight"
                  style={{
                    background: "var(--store-on-accent)",
                    color: "var(--store-accent)",
                    borderRadius: "var(--store-button-radius)",
                  }}
                >
                  {content.ctaLabel}
                </a>
              ) : null}
            </div>
          </StoreContainer>
        </StoreSection>
      );
    }

    case "CATEGORY_NAV": {
      if (data.categories.length === 0) return null;
      return (
        <StoreSection>
          <StoreContainer preset={theme.preset}>
            <SectionHeading
              heading={content.heading}
              subheading={content.subheading}
            />
            <div className="flex flex-wrap gap-2">
              {data.categories.map((category) => (
                <a
                  key={category.id}
                  href={data.categoryHref(category.slug)}
                  className="px-5 py-2.5 font-bold text-sm transition-opacity duration-150 hover:opacity-75 motion-reduce:transition-none"
                  style={{
                    border:
                      "var(--store-border-width) solid var(--store-border)",
                    borderRadius: "var(--store-button-radius)",
                  }}
                >
                  {category.name}
                </a>
              ))}
            </div>
          </StoreContainer>
        </StoreSection>
      );
    }

    case "BRAND_INTRO": {
      const body = content.body || data.storeBio;
      if (!body) return null;
      return (
        <StoreSection>
          <StoreContainer preset={theme.preset}>
            <div
              className={cn(
                theme.preset === "MINIMAL_LUXURY"
                  ? "mx-auto max-w-2xl text-center"
                  : "max-w-2xl",
              )}
            >
              <SectionHeading heading={content.heading} />
              <p
                className="text-base leading-relaxed"
                style={{ color: "var(--store-muted)" }}
              >
                {body}
              </p>
            </div>
          </StoreContainer>
        </StoreSection>
      );
    }

    case "FEATURED_COLLECTIONS": {
      if (data.categories.length === 0) return null;
      return (
        <StoreSection>
          <StoreContainer preset={theme.preset}>
            <SectionHeading
              heading={content.heading}
              subheading={content.subheading}
            />
            <div
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
              style={{ gap: "var(--store-grid-gap)" } as CSSProperties}
            >
              {data.categories.slice(0, content.limit ?? 3).map((category) => (
                <a
                  key={category.id}
                  href={data.categoryHref(category.slug)}
                  className="flex items-center justify-between px-5 py-6 text-base font-bold tracking-tight transition-opacity duration-150 hover:opacity-80 motion-reduce:transition-none"
                  style={{
                    background: "var(--store-surface)",
                    color: "var(--store-surface-fg)",
                    borderRadius: "var(--store-card-radius)",
                    border:
                      "var(--store-border-width) solid var(--store-border)",
                  }}
                >
                  {category.name}
                  <span aria-hidden="true">→</span>
                </a>
              ))}
            </div>
          </StoreContainer>
        </StoreSection>
      );
    }

    case "FEATURED_PRODUCTS":
    case "NEW_ARRIVALS":
    case "BEST_SELLERS": {
      const source =
        section.kind === "NEW_ARRIVALS"
          ? data.newArrivals
          : section.kind === "BEST_SELLERS"
            ? data.bestSellers
            : content.itemIds?.length
              ? data.products.filter((product) =>
                  content.itemIds?.includes(product.id),
                )
              : data.products;

      const products = source.slice(0, content.limit ?? 8);
      if (products.length === 0) return null;

      return (
        <StoreSection>
          <StoreContainer preset={theme.preset}>
            <SectionHeading
              heading={content.heading}
              subheading={content.subheading}
            />
            <ProductGrid
              products={products}
              theme={theme}
              productHref={data.productHref}
              priority={first}
            />
          </StoreContainer>
        </StoreSection>
      );
    }

    default:
      return null;
  }
}
