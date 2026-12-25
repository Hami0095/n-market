import { EmptyState } from "@marketplace/ui";
import { LayoutGrid } from "lucide-react";
import type { Metadata } from "next";
import { CategoryCard } from "../../components/marketing/category-card";
import { productsApi, settled } from "../../lib/api";

export const metadata: Metadata = {
  title: "Categories",
  description: "Browse Trinklin by category.",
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
        <p className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-violet/40 px-3 py-1 text-xs font-bold uppercase tracking-widest text-ink/70">
          Browse
        </p>
        <h1 className="mt-4 text-headline font-bold tracking-tight">
          Shop by category
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-neutral-500 sm:text-base">
          Every category is filled by independent sellers across Pakistan.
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
          {categories.map((category, index) => (
            <CategoryCard key={category.id} category={category} index={index} />
          ))}
        </div>
      )}
    </div>
  );
}
