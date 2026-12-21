import { Button, InstagramGlyph, Reveal, StaggerItem } from "@marketplace/ui";
import { ArrowRight, Store, Truck } from "lucide-react";
import Link from "next/link";
import { ContentFeed } from "../components/creator/content-feed";
import { CategoryCard } from "../components/marketing/category-card";
import { Hero } from "../components/marketing/hero";
import { ProductGrid } from "../components/marketing/product-grid";
import { ProductRail } from "../components/marketing/product-rail";
import { SectionHeader } from "../components/marketing/section-header";
import { StoreCard } from "../components/marketing/store-card";
import { productsApi, settled, storesApi } from "../lib/api";

/**
 * Marketplace landing page.
 *
 * Rendered per request, because the catalogue is live data: prices and stock
 * must never be served from a build-time snapshot. Each section resolves
 * independently, so one unavailable endpoint degrades that section to an empty
 * state rather than blanking the page.
 */
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [trending, recent, categories, featuredStores, newStores] =
    await Promise.all([
      settled(productsApi.listTrendingProducts(10), [], "trending products"),
      settled(productsApi.listRecentProducts(8), [], "recent products"),
      settled(productsApi.listCategories(), [], "categories"),
      settled(storesApi.listFeaturedStores(6), [], "featured stores"),
      settled(storesApi.listNewStores(4), [], "new stores"),
    ]);

  return (
    <>
      <Hero collage={trending.slice(0, 5)} stores={newStores} />

      {/* Feed ---------------------------------------------------------- */}
      <section className="page-shell mt-20 sm:mt-24">
        <SectionHeader
          overline="From our sellers"
          title="Latest posts"
          description="What sellers are showing right now. Creators you follow come first."
          href="/feed"
        />
        <ContentFeed className="mt-8" limit={8} />
      </section>

      {/* Trending ------------------------------------------------------ */}
      {trending.length > 0 ? (
        <section className="page-shell mt-20 sm:mt-24">
          <SectionHeader
            overline="Moving fast"
            title="Trending this week"
            description="What customers are buying across the marketplace right now."
            href="/products?sort=POPULAR"
          />
          <div className="mt-8">
            <ProductRail products={trending} />
          </div>
        </section>
      ) : null}

      {/* Featured stores ---------------------------------------------- */}
      {featuredStores.length > 0 ? (
        <section className="page-shell mt-20 sm:mt-24">
          <SectionHeader
            overline="Featured stores"
            title="Brands worth following"
            description="Independent sellers running their own storefronts, from Karachi to Gilgit."
            href="/stores"
          />
          <Reveal className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featuredStores.map((store, index) => (
              <StaggerItem key={store.id}>
                <StoreCard store={store} priority={index < 3} />
              </StaggerItem>
            ))}
          </Reveal>
        </section>
      ) : null}

      {/* Categories ---------------------------------------------------- */}
      {categories.length > 0 ? (
        <section className="page-shell mt-20 sm:mt-24">
          <SectionHeader
            overline="Browse"
            title="Popular categories"
            href="/categories"
          />
          <Reveal className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {categories.slice(0, 8).map((category) => (
              <StaggerItem key={category.id}>
                <CategoryCard category={category} />
              </StaggerItem>
            ))}
          </Reveal>
        </section>
      ) : null}

      {/* Seller pitch -------------------------------------------------- */}
      <section className="page-shell mt-24 sm:mt-28">
        <div className="overflow-hidden rounded-xl bg-charcoal px-6 py-14 text-canvas sm:px-12 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr] lg:items-center lg:gap-16">
            <div>
              <p className="text-overline font-medium uppercase tracking-[0.14em] text-lime">
                For sellers
              </p>
              <h2 className="mt-3 text-headline font-medium tracking-tight text-balance">
                Your Instagram is a feed. This is a store.
              </h2>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-canvas/70 text-pretty sm:text-base">
                Import what you have already posted, set your prices and stock,
                and share one link. Orders, customers and delivery details all
                live in one place — no more DMs and screenshots.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button asChild size="lg">
                  <Link href="/sell">
                    Open your store
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="ghost"
                  className="text-canvas hover:bg-canvas/10 hover:text-canvas"
                >
                  <Link href="/sell#pricing">See the fees</Link>
                </Button>
              </div>
            </div>

            <ul className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
              {[
                {
                  icon: InstagramGlyph,
                  title: "Import from Instagram",
                  body: "Pull in your posts, then confirm the details a post can never tell us — price, stock and sizes.",
                },
                {
                  icon: Store,
                  title: "A storefront of your own",
                  body: "Pick a theme, set your colours, and publish at a link your customers can remember.",
                },
                {
                  icon: Truck,
                  title: "Orders you can track",
                  body: "Accept, pack and dispatch. Your customers see every step without having to ask.",
                },
              ].map(({ icon: Icon, title, body }) => (
                <li
                  key={title}
                  className="rounded-lg border border-canvas/15 bg-canvas/5 p-5"
                >
                  <Icon className="h-5 w-5 text-lime" aria-hidden="true" />
                  <h3 className="mt-3 text-sm font-medium">{title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-canvas/60">
                    {body}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Recently added ------------------------------------------------ */}
      {recent.length > 0 ? (
        <section className="page-shell mt-20 sm:mt-24">
          <SectionHeader
            overline="Just listed"
            title="Recently added"
            description="The newest pieces across every store on the marketplace."
            href="/products?sort=NEWEST"
          />
          <div className="mt-8">
            <ProductGrid products={recent} columns={4} />
          </div>
        </section>
      ) : null}

      {/* New and emerging brands --------------------------------------- */}
      {newStores.length > 0 ? (
        <section className="page-shell mt-20 sm:mt-24">
          <SectionHeader
            overline="New here"
            title="New and emerging brands"
            description="Stores that opened in the last few weeks. Be among their first customers."
            href="/stores?sort=NEWEST"
          />
          <Reveal className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {newStores.map((store) => (
              <StaggerItem key={store.id}>
                <StoreCard store={store} />
              </StaggerItem>
            ))}
          </Reveal>
        </section>
      ) : null}
    </>
  );
}
