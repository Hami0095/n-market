"use client";

import type {
  ProductCard as ProductCardData,
  StoreCard,
} from "@marketplace/types";
import { Button, InstagramGlyph } from "@marketplace/ui";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { SearchField } from "../layout/search-field";

/**
 * Editorial hero.
 *
 * The collage is built from real storefront and product imagery rather than
 * illustration. Tiles animate in with a short stagger and only translate and
 * fade, so the headline and search bar are usable immediately.
 */
export function Hero({
  collage,
  stores,
}: {
  collage: ProductCardData[];
  stores: StoreCard[];
}) {
  return (
    <section className="page-shell pt-10 sm:pt-14 lg:pt-20">
      <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        >
          <p className="inline-flex items-center gap-2 rounded-full bg-lime/30 px-3 py-1.5 text-xs font-medium text-ink">
            <InstagramGlyph className="h-3.5 w-3.5" />
            Built for Instagram sellers
          </p>

          <h1 className="mt-5 text-display font-medium">
            Discover independent
            <br />
            brands. Buy{" "}
            <span className="relative inline-block">
              direct
              <motion.span
                aria-hidden="true"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{
                  duration: 0.5,
                  delay: 0.25,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="absolute inset-x-0 bottom-1.5 -z-10 h-3 origin-left bg-lime sm:bottom-2.5 sm:h-4"
              />
            </span>
            .
          </h1>

          <p className="mt-6 max-w-lg text-base leading-relaxed text-neutral-600 text-pretty sm:text-lg">
            Hundreds of Pakistani makers and Instagram businesses, each with
            their own store. Browse the marketplace, or shop a brand&rsquo;s
            storefront the way they intended it.
          </p>

          <div className="mt-8 max-w-xl">
            <SearchField
              expandOnFocus={false}
              size="lg"
              placeholder="Search for lawn kurtas, ceramics, silver…"
            />
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button asChild size="lg">
              <Link href="/stores">
                Explore stores
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/sell">Start selling</Link>
            </Button>
          </div>

          {stores.length > 0 ? (
            <p className="mt-7 text-xs text-neutral-500">
              Recently joined:{" "}
              {stores.slice(0, 3).map((store, index) => (
                <span key={store.id}>
                  {index > 0 ? ", " : ""}
                  <Link
                    href={`/creator/${store.username}`}
                    className="font-medium text-ink underline decoration-neutral-300 underline-offset-2 transition-colors hover:decoration-ink"
                  >
                    {store.name}
                  </Link>
                </span>
              ))}
            </p>
          ) : null}
        </motion.div>

        <HeroCollage products={collage} />
      </div>
    </section>
  );
}

function HeroCollage({ products }: { products: ProductCardData[] }) {
  const tiles = products.slice(0, 5);
  if (tiles.length < 5) return null;

  // Layout is fixed so the collage keeps its composition at every breakpoint.
  const layout = [
    "col-span-2 row-span-2 aspect-square",
    "col-span-2 aspect-[4/3]",
    "aspect-square",
    "aspect-square",
    "col-span-2 aspect-[16/9]",
  ];

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: 0.06, delayChildren: 0.1 } },
      }}
      className="grid grid-cols-4 gap-2.5 sm:gap-3"
    >
      {tiles.map((product, index) => (
        <motion.div
          key={product.id}
          variants={{
            hidden: { opacity: 0, y: 14 },
            visible: { opacity: 1, y: 0 },
          }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className={layout[index]}
        >
          <Link
            href={`/product/${product.slug}`}
            className="group relative block h-full w-full overflow-hidden rounded-lg bg-neutral-100"
          >
            {product.imageUrl ? (
              <Image
                src={product.imageUrl}
                alt={product.imageAlt}
                fill
                priority={index === 0}
                sizes="(max-width: 1024px) 50vw, 25vw"
                className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:scale-105"
              />
            ) : null}
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/70 to-transparent p-3 pt-8 text-[0.6875rem] font-medium text-canvas opacity-0 transition-opacity duration-200 group-hover:opacity-100">
              {product.store.name}
            </span>
          </Link>
        </motion.div>
      ))}
    </motion.div>
  );
}
