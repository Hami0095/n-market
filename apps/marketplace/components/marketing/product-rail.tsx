"use client";

import type { ProductCard as ProductCardData } from "@marketplace/types";
import { Button, cn } from "@marketplace/ui";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ProductCard } from "../commerce/product-card";

/**
 * Horizontally scrolling rail.
 *
 * Uses native scroll snapping rather than a JS carousel, so flicking on a
 * phone feels right and keyboard users can tab through the cards normally.
 * The arrow buttons are a desktop convenience and are hidden when the rail
 * does not overflow.
 */
export function ProductRail({
  products,
  className,
}: {
  products: ProductCardData[];
  className?: string;
}) {
  const railRef = useRef<HTMLUListElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateArrows = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;
    setCanScrollLeft(rail.scrollLeft > 4);
    setCanScrollRight(
      rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 4,
    );
  }, []);

  useEffect(() => {
    updateArrows();
    const rail = railRef.current;
    if (!rail) return;
    rail.addEventListener("scroll", updateArrows, { passive: true });
    window.addEventListener("resize", updateArrows);
    return () => {
      rail.removeEventListener("scroll", updateArrows);
      window.removeEventListener("resize", updateArrows);
    };
  }, [updateArrows, products.length]);

  function scrollBy(direction: 1 | -1) {
    const rail = railRef.current;
    if (!rail) return;
    rail.scrollBy({
      left: direction * rail.clientWidth * 0.8,
      behavior: "smooth",
    });
  }

  return (
    <div className={cn("relative", className)}>
      <ul
        ref={railRef}
        className="scroll-rail -mx-4 flex snap-x snap-mandatory gap-5 overflow-x-auto px-4 py-2 sm:-mx-1 sm:px-1"
      >
        {products.map((product, index) => (
          <li
            key={product.id}
            className="w-[43vw] shrink-0 snap-start sm:w-56 lg:w-[23%]"
          >
            <ProductCard product={product} priority={index < 3} />
          </li>
        ))}
      </ul>

      {(canScrollLeft || canScrollRight) && (
        <div className="pointer-events-none absolute top-[35%] -inset-x-4 hidden justify-between lg:flex">
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Scroll left"
            disabled={!canScrollLeft}
            onClick={() => scrollBy(-1)}
            className="pointer-events-auto size-11 rounded-full border-ink bg-canvas shadow-raised disabled:pointer-events-none disabled:invisible"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Scroll right"
            disabled={!canScrollRight}
            onClick={() => scrollBy(1)}
            className="pointer-events-auto size-11 rounded-full border-ink bg-canvas shadow-raised disabled:pointer-events-none disabled:invisible"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>
  );
}
