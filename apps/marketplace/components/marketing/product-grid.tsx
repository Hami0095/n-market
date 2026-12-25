"use client";

import type { ProductCard as ProductCardData } from "@marketplace/types";
import { cn } from "@marketplace/ui";
import { motion } from "framer-motion";
import { ProductCard, ProductCardSkeleton } from "../commerce/product-card";

const COLUMN_CLASSES = {
  2: "grid-cols-2",
  3: "grid-cols-2 sm:grid-cols-3",
  4: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4",
} as const;

/**
 * Responsive product grid with a staggered entrance.
 *
 * The stagger is capped at the first dozen cards — beyond that the delay would
 * be long enough to feel like the page is withholding content.
 */
export function ProductGrid({
  products,
  columns = 4,
  className,
}: {
  products: ProductCardData[];
  columns?: 2 | 3 | 4;
  className?: string;
}) {
  return (
    <motion.ul
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: 0.03 } },
      }}
      className={cn(
        "grid gap-x-3 gap-y-7 sm:gap-x-6 sm:gap-y-10",
        COLUMN_CLASSES[columns],
        className,
      )}
    >
      {products.map((product, index) => (
        <motion.li
          key={product.id}
          variants={
            index < 12
              ? { hidden: { opacity: 0, y: 8 }, visible: { opacity: 1, y: 0 } }
              : undefined
          }
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        >
          <ProductCard product={product} priority={index < 4} />
        </motion.li>
      ))}
    </motion.ul>
  );
}

export function ProductGridSkeleton({
  count = 8,
  columns = 4,
}: {
  count?: number;
  columns?: 2 | 3 | 4;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      className={cn("grid gap-x-3 gap-y-7 sm:gap-x-6 sm:gap-y-10", COLUMN_CLASSES[columns])}
    >
      <span className="sr-only">Loading products</span>
      {Array.from({ length: count }, (_, index) => (
        <ProductCardSkeleton key={index} />
      ))}
    </div>
  );
}
