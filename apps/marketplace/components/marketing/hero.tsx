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
    <section className="page-shell tr-hero">
      <div className="tr-hero-layout">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        >
          <p className="inline-flex items-center gap-2.5 text-xs font-bold uppercase tracking-[0.12em]"
            style={{ color: "#251337" }}
          >
            <span className="inline-block size-2.5 rounded-full bg-coral" />
            Now live in Pakistan
          </p>

          <h1 className="tr-headline font-bold" style={{ letterSpacing: "-0.076em" }}>
            Discover independent
            <br />
            brands. Buy{" "}
            <span className="relative inline-block italic">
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
                className="absolute -bottom-[0.14em] left-0 w-[112%] origin-left text-coral"
              >
                <svg viewBox="0 0 330 20" fill="currentColor">
                  <path d="M1 15Q110 -7 325 7L330 14Q146 6 5 20Z" />
                </svg>
              </motion.span>
            </span>
            .
          </h1>

          <p className="mt-7 max-w-[48ch] text-base leading-[1.52] tracking-[-0.012em] text-neutral-600 text-pretty sm:text-lg">
            Hundreds of Pakistani makers and Instagram businesses, each with
            their own shop on Trinklin. Browse, or visit a brand&rsquo;s
            storefront the way they intended it.
          </p>

          <div className="tr-search mt-6 max-w-lg">
            <SearchField
              expandOnFocus={false}
              size="lg"
              placeholder="Search for lawn kurtas, ceramics, silver…"
            />
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Button asChild size="lg">
              <Link href="/stores" className="tr-explore">
                Explore stores
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/sell" className="tr-sell">Start selling</Link>
            </Button>
          </div>

          {stores.length > 0 ? (
            <p className="mt-5 text-[0.8125rem] leading-relaxed text-neutral-500">
              Recently joined:{" "}
              {stores.slice(0, 3).map((store, index) => (
                <span key={store.id}>
                  {index > 0 ? ", " : ""}
                  <Link
                    href={`/creator/${store.username}`}
                    className="font-bold text-ink underline decoration-lilac decoration-2 underline-offset-4 transition-colors hover:decoration-ink"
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
    "col-span-3 row-span-3",
    "col-span-3 row-span-3",
    "col-span-2 row-span-2",
    "col-span-2 row-span-2",
    "col-span-2 row-span-2",
  ];

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: 0.06, delayChildren: 0.1 } },
      }}
      className="tr-collage"
    >
      <div className="tr-frame">
        <div className="tr-window" aria-hidden="true">
          <span /><span /><span /><i />
          <InstagramGlyph />
        </div>
        <div className="tr-tiles">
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
                className="group relative block h-full w-full overflow-hidden rounded-[2.4cqw] bg-pink focus-visible:outline-ink"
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
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/70 to-transparent p-3 pt-8 text-[0.6875rem] font-medium text-canvas opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
                  {product.store.name}
                </span>
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
      <div className="tr-sticker" aria-hidden="true">
        <svg viewBox="0 0 100 100">
          <path fill="#dcff59" d="M50 0 57 10 67 3 70 15 82 12 81 24 93 25 88 36 99 41 91 50 99 59 88 64 93 75 81 76 82 88 70 85 67 97 57 90 50 100 43 90 33 97 30 85 18 88 19 76 7 75 12 64 1 59 9 50 1 41 12 36 7 25 19 24 18 12 30 15 33 3 43 10Z" />
          <path fill="#251337" d="M50 74 28 51C9 29 38 16 50 36 62 16 91 29 72 51Z" />
        </svg>
      </div>
      <svg className="tr-spark" aria-hidden="true" viewBox="0 0 100 100">
        <path stroke="#251337" strokeWidth="3" fill="#ff795f" d="M50 4Q54 46 96 50Q54 54 50 96Q46 54 4 50Q46 46 50 4Z" />
      </svg>
    </motion.div>
  );
}
