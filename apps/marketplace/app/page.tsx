import { InstagramGlyph, Reveal, StaggerItem } from "@marketplace/ui";
import { ArrowRight, Store, Truck } from "lucide-react";
import Link from "next/link";
import { CategoryCard } from "../components/marketing/category-card";
import { Hero } from "../components/marketing/hero";
import { ProductGrid } from "../components/marketing/product-grid";
import { ProductRail } from "../components/marketing/product-rail";
import { SectionHeader } from "../components/marketing/section-header";
import { StoreCard } from "../components/marketing/store-card";
import { TickerStrip } from "../components/marketing/ticker-strip";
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

      <TickerStrip />

      {/* Trending ------------------------------------------------------ */}
      {trending.length > 0 ? (
        <section className="page-shell mt-20 sm:mt-24">
          <SectionHeader
            overline="Moving fast"
            title="Trending this week"
            description="What customers are buying across Trinklin right now."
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
            {categories.slice(0, 8).map((category, index) => (
              <StaggerItem key={category.id}>
                <CategoryCard category={category} index={index} />
              </StaggerItem>
            ))}
          </Reveal>
        </section>
      ) : null}

      {/* How it works ------------------------------------------------- */}
      <section className="page-shell mt-20 sm:mt-24">
        <h2
          className="text-headline font-bold"
          style={{ letterSpacing: "-0.065em" }}
        >
          How it works
        </h2>
        <div className="mt-8 grid gap-5 sm:grid-cols-2">
          {/* Shopper card — lilac */}
          <div
            className="rounded-[1.6rem] p-8 sm:p-10"
            style={{ background: "#dccbff" }}
          >
            <p className="text-xs font-bold uppercase tracking-widest text-ink/60">
              For shoppers
            </p>
            <h3
              className="mt-5 text-[clamp(1.6rem,3vw,2.4rem)] font-bold leading-[1.08]"
              style={{ letterSpacing: "-0.055em", color: "#251337" }}
            >
              From &ldquo;price please?&rdquo;
              <br />
              to &ldquo;I&rsquo;ll take it.&rdquo;
            </h3>
            <p className="mt-5 max-w-sm text-base leading-relaxed text-ink/70">
              Browse products from independent Pakistani shops, see real prices
              and stock, and check out without sending a single DM.
            </p>
            <div className="mt-8">
              <Link
                href="/products"
                className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold transition-transform hover:-translate-y-0.5"
                style={{ background: "#251337", color: "#fcf9f2" }}
              >
                Start browsing
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* Seller card — lime */}
          <div
            className="rounded-[1.6rem] p-8 sm:p-10"
            style={{ background: "#dcff59" }}
          >
            <p className="text-xs font-bold uppercase tracking-widest text-ink/60">
              For sellers
            </p>
            <h3
              className="mt-5 text-[clamp(1.6rem,3vw,2.4rem)] font-bold leading-[1.08]"
              style={{ letterSpacing: "-0.055em", color: "#251337" }}
            >
              Your shop.
              <br />
              In one link.
            </h3>
            <p className="mt-5 max-w-sm text-base leading-relaxed text-ink/70">
              Connect your Instagram, add your products and make the page yours
              with your logo and colours. Share it in your bio and manage
              prices, orders and customers in one place.
            </p>
            <div className="mt-8">
              <Link
                href="/sell"
                className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold transition-transform hover:-translate-y-0.5"
                style={{ background: "#251337", color: "#fcf9f2" }}
              >
                Open your store
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Seller pitch -------------------------------------------------- */}
      <section className="page-shell mt-24 sm:mt-28">
        <div className="overflow-hidden rounded-[1.6rem] bg-charcoal px-6 py-14 text-canvas sm:px-12 sm:py-20"
          style={{ border: "1.5px solid #251337" }}
        >
          <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr] lg:items-center lg:gap-16">
            <div>
              <p className="text-overline font-bold uppercase tracking-[0.14em] text-lime">
                For sellers
              </p>
              <h2
                className="mt-3 text-headline font-bold text-balance"
                style={{ letterSpacing: "-0.065em" }}
              >
                Your Instagram is a feed. This is a store.
              </h2>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-canvas/70 text-pretty sm:text-base">
                Import what you have already posted, set your prices and stock,
                and share one link. Orders, customers and delivery details all
                live in one place — no more DMs and screenshots.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href="/sell"
                  className="inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-sm font-bold transition-transform hover:-translate-y-0.5"
                  style={{ background: "#dcff59", color: "#251337" }}
                >
                  Open your store
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/sell#pricing"
                  className="inline-flex items-center gap-2 rounded-full border px-6 py-3.5 text-sm font-bold text-canvas/70 transition-transform hover:-translate-y-0.5"
                  style={{ borderColor: "rgba(255,255,255,0.2)" }}
                >
                  See the fees
                </Link>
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
                  className="rounded-xl border border-canvas/15 bg-canvas/5 p-5"
                >
                  <Icon className="h-5 w-5 text-lime" aria-hidden="true" />
                  <h3 className="mt-3 text-sm font-bold">{title}</h3>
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
            description="The newest pieces across every store on Trinklin."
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
