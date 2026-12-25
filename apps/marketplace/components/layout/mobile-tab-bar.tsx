"use client";

import { cn } from "@marketplace/ui";
import { motion } from "framer-motion";
import { Heart, Home, LayoutGrid, Store, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "Home", icon: Home, exact: true },
  { href: "/products", label: "Explore", icon: LayoutGrid, exact: false },
  { href: "/stores", label: "Stores", icon: Store, exact: false },
  { href: "/account/wishlist", label: "Saved", icon: Heart, exact: false },
  { href: "/account", label: "Account", icon: User, exact: true },
] as const;

/**
 * Bottom navigation for mobile.
 *
 * Hidden from large screens, where the header carries the same destinations.
 * Respects the device's safe-area inset so it is not cut off by a home bar.
 */
export function MobileTabBar() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-ink/25 bg-canvas/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
    >
      <ul className="flex items-stretch">
        {TABS.map(({ href, label, icon: Icon, exact }) => {
          const isActive = exact
            ? pathname === href
            : pathname.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "relative isolate flex h-16 flex-col items-center justify-center gap-1 text-[0.6875rem] font-bold transition-colors duration-150",
                  isActive ? "text-ink" : "text-neutral-500",
                )}
              >
                {isActive ? (
                  <motion.span
                    layoutId="mobile-tab-indicator"
                    className="absolute -z-10 top-1.5 h-8 w-12 rounded-full bg-lime"
                    transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  />
                ) : null}
                <Icon
                  className={cn("h-5 w-5", isActive && "text-ink")}
                  aria-hidden="true"
                />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
