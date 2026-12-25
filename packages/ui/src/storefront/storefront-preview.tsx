"use client";

import type {
  StorefrontHomepageConfig,
  StorefrontThemeConfig,
} from "@marketplace/types";
import { StoreFooter, StoreHeader, StorefrontRoot } from "./storefront-chrome";
import { StorefrontSectionView, type SectionData } from "./storefront-sections";

/**
 * Live storefront preview.
 *
 * Renders the real storefront components with the draft configuration, so what
 * the seller sees here is what the published page will render — not a
 * simplified mock-up of it.
 *
 * The products shown are the seller's own, passed in by the caller. When the
 * catalogue is still empty the preview says so rather than inventing stock,
 * because a preview full of products that do not exist teaches the seller
 * nothing about their own store.
 */
export function StorefrontPreview({
  theme,
  homepage,
  data,
  viewport,
}: {
  theme: StorefrontThemeConfig;
  homepage: StorefrontHomepageConfig;
  data: SectionData;
  viewport: "desktop" | "mobile";
}) {
  const sections = homepage.sections.filter((section) => section.enabled);

  return (
    <div className="overflow-hidden rounded-xl border-[1.5px] border-ink bg-lilac/35 shadow-raised">
      <div className="flex items-center gap-1.5 border-b border-ink bg-canvas px-5 py-3">
        <span className="size-2.5 rounded-full border border-ink bg-coral [&:nth-child(2)]:bg-lime [&:nth-child(3)]:bg-lilac" />
        <span className="size-2.5 rounded-full border border-ink bg-coral [&:nth-child(2)]:bg-lime [&:nth-child(3)]:bg-lilac" />
        <span className="size-2.5 rounded-full border border-ink bg-coral [&:nth-child(2)]:bg-lime [&:nth-child(3)]:bg-lilac" />
        <span className="ml-2 truncate text-xs font-bold text-ink">
          {viewport === "mobile" ? "Mobile preview" : "Desktop preview"}
        </span>
      </div>

      <div className="tr-workspace flex justify-center overflow-x-hidden p-2 sm:p-4">
        <div
          className="w-full overflow-hidden rounded-md shadow-subtle"
          style={{ maxWidth: viewport === "mobile" ? "22rem" : "100%" }}
        >
          <StorefrontRoot theme={theme}>
            <StoreHeader
              theme={theme}
              name={data.storeName}
              logoUrl={null}
              tagline={data.storeBio}
              links={data.categories.slice(0, 4).map((category) => ({
                label: category.name,
                href: "#",
              }))}
            />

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

            <StoreFooter theme={theme} name={data.storeName} />
          </StorefrontRoot>
        </div>
      </div>

      {data.products.length === 0 ? (
        <p className="border-t border-neutral-200 bg-canvas px-3 py-2 text-[0.6875rem] leading-relaxed text-neutral-500">
          You have no products yet, so the product sections are empty here and
          will be empty on your storefront. Add a product to see them fill in.
        </p>
      ) : null}
    </div>
  );
}
