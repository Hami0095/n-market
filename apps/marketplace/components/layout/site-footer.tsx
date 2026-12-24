import { InstagramGlyph, Separator } from "@marketplace/ui";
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
        href: "mailto:info@trinklin.com?subject=General%20enquiry",
        label: "General enquiries",
      },
    ],
  },
] as const;

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-neutral-200 bg-surface">
      <div className="page-shell py-14">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_repeat(4,1fr)]">
          <div className="max-w-xs">
            <Logo />
            <p className="mt-4 text-sm leading-relaxed text-neutral-500 text-pretty">
              Finds worth sharing. Every independent shop gets their own link —
              every customer discovers brands they love.
            </p>
            <a
              href="https://instagram.com"
              target="_blank"
              rel="noreferrer noopener"
              className="mt-5 inline-flex items-center gap-2 text-sm text-neutral-500 transition-colors hover:text-ink"
            >
              <InstagramGlyph className="h-4 w-4" />
              Follow along
            </a>
          </div>

          {COLUMNS.map((column) => (
            <nav key={column.heading} aria-label={column.heading}>
              <h2 className="text-overline font-medium uppercase tracking-[0.14em] text-neutral-400">
                {column.heading}
              </h2>
              <ul className="mt-4 space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="text-sm text-neutral-600 transition-colors hover:text-ink"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <Separator className="my-10" />

        <div className="flex flex-col gap-3 text-xs text-neutral-500 sm:flex-row sm:items-center sm:justify-between">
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
