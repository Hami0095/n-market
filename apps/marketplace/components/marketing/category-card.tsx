import type { Category } from "@marketplace/types";
import { cn } from "@marketplace/ui";
import Image from "next/image";
import Link from "next/link";
import { pluralize } from "../../lib/format";

/** Image-led category tile. */
export function CategoryCard({
  category,
  className,
}: {
  category: Category;
  className?: string;
}) {
  return (
    <Link
      href={`/products?category=${encodeURIComponent(category.slug)}`}
      className={cn(
        "group relative block aspect-[4/3] overflow-hidden rounded-lg bg-neutral-100",
        className,
      )}
    >
      {category.imageUrl ? (
        <Image
          src={category.imageUrl}
          alt=""
          fill
          sizes="(max-width: 640px) 45vw, (max-width: 1024px) 30vw, 22vw"
          className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:scale-105"
        />
      ) : null}
      {/* Gradient keeps the label readable over any photograph. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/10 to-transparent"
      />
      <div className="absolute inset-x-0 bottom-0 p-4">
        <h3 className="text-sm font-medium text-canvas">{category.name}</h3>
        <p className="text-xs text-canvas/70 tabular-nums">
          {pluralize(category.productCount, "product")}
        </p>
      </div>
    </Link>
  );
}
