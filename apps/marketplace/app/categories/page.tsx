import { EmptyState } from "@marketplace/ui";
import { LayoutGrid } from "lucide-react";
import type { Metadata } from "next";
import { CategoryCard } from "../../components/marketing/category-card";
import { productsApi, settled } from "../../lib/api";

export const metadata: Metadata = {
  title: "Categories",
  description: "Browse the marketplace by category.",
};

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const categories = await settled(
    productsApi.listCategories(),
    [],
    "categories",
  );

  return (
    <div className="page-shell py-10 sm:py-14">
      <header className="max-w-2xl">
        <p className="text-overline font-medium uppercase tracking-[0.14em] text-neutral-400">
          Browse
        </p>
        <h1 className="mt-2 text-headline font-medium tracking-tight">
          Shop by category
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-neutral-500 sm:text-base">
          Every category is filled by independent sellers, not a central
          warehouse.
        </p>
      </header>

      {categories.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={<LayoutGrid className="h-6 w-6" aria-hidden="true" />}
          title="Categories aren't available right now"
          description="We couldn't reach the catalogue service. Try refreshing in a moment."
        />
      ) : (
        <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {categories.map((category) => (
            <CategoryCard key={category.id} category={category} />
          ))}
        </div>
      )}
    </div>
  );
}
