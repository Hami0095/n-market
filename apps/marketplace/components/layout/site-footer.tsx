import { InstagramGlyph } from "@marketplace/ui";
import Link from "next/link";
import { Logo } from "./logo";

const COLUMNS = [
  {
    heading: "Shop",
    links: [
      { href: "/products", label: "All products" },
      { href: "/categories", label: "Categories" },
      { href: "/stores", label: "Discover stores" },
      { href: "/search", label: "Search" },
    ],
  },
  {
    heading: "Sell",
    links: [
      { href: "/sell", label: "Become a seller" },
      { href: "/sell#instagram", label: "Import from Instagram" },
      { href: "/sell#pricing", label: "Fees" },
    ],
  },
  {
    heading: "Account",
    links: [
      { href: "/account", label: "Profile" },
      { href: "/account/orders", label: "Orders" },
      { href: "/account/wishlist", label: "Wishlist" },
    ],
  },
  {
    heading: "Legal",
    links: [
      { href: "/terms", label: "Terms and conditions" },
      { href: "/privacy", label: "Privacy policy" },
      { href: "/cookies", label: "Cookie policy" },
    ],
  },
  {
    heading: "Help",
    links: [
      { href: "/help", label: "Help centre" },
      {
        href: "mailto:support@trinklin.com?subject=Order%20support",
        label: "Order support",
      },
      {
        href: "mailto:info@trinklin.com?subject=General%20inquiry",
        label: "General inquiries",
      },
    ],
  },
] as const;

export function SiteFooter() {
  return (
    <footer
      className="mt-16 pb-20 lg:mt-24 lg:pb-0"
      style={{ background: "#251337", color: "#fcf9f2" }}
    >
      <div className="page-shell py-14">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-[1.8fr_repeat(5,minmax(0,1fr))]">
          <div className="col-span-full max-w-sm lg:col-span-1">
            <span
              className="text-4xl font-bold lowercase"
              style={{ letterSpacing: "-0.065em", color: "#dcff59" }}
            >
              Trinklin
            </span>
            <p
              className="mt-4 text-sm leading-relaxed text-pretty"
              style={{ color: "rgba(252,249,242,0.8)" }}
            >
              Finds worth sharing. Every independent shop gets their own link —
              every customer discovers brands they love.
            </p>
            <a
              href="https://instagram.com/trinklin.pk"
              target="_blank"
              rel="noreferrer noopener"
              className="mt-5 inline-flex items-center gap-2 text-sm transition-colors hover:underline hover:underline-offset-4"
              style={{ color: "rgba(252,249,242,0.8)" }}
            >
              <InstagramGlyph className="h-4 w-4" />
              Follow along
            </a>
          </div>

          {COLUMNS.map((column) => (
            <nav key={column.heading} aria-label={column.heading}>
              <h2
                className="text-base font-bold tracking-tight"
                style={{ color: "#dcff59" }}
              >
                {column.heading}
              </h2>
              <ul className="mt-4 space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="text-sm transition-colors hover:underline hover:underline-offset-4"
                      style={{ color: "rgba(252,249,242,0.85)" }}
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div
          className="my-10 h-px"
          style={{ background: "rgba(252,249,242,0.1)" }}
        />

        <div
          className="flex flex-col gap-3 text-xs sm:flex-row sm:items-center sm:justify-between"
          style={{ color: "rgba(252,249,242,0.72)" }}
        >
          <p>
            &copy; {new Date().getFullYear()} Trinklin &middot; Finds worth
            sharing.
          </p>
          <p className="tabular-nums">Prices shown in PKR, inclusive of tax.</p>
        </div>
      </div>
    </footer>
  );
}
