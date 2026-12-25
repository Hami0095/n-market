"use client";

import {
  Button,
  Drawer,
  DrawerContent,
  DrawerPresence,
  DrawerTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  cn,
} from "@marketplace/ui";
import { motion, useMotionValueEvent, useScroll } from "framer-motion";
import {
  Heart,
  HelpCircle,
  LayoutGrid,
  LogIn,
  LogOut,
  Menu,
  Package,
  Store,
  User,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authApi } from "../../lib/api";
import { config } from "../../lib/config";
import {
  useCurrentUser,
  useRefreshCurrentUser,
} from "../../lib/use-current-user";
import { CartButton } from "../commerce/cart-button";
import { Logo } from "./logo";
import { NavLink } from "./nav-link";
import { SearchField } from "./search-field";

const PRIMARY_LINKS = [
  { href: "/products", label: "Explore" },
  { href: "/categories", label: "Categories" },
  { href: "/stores", label: "Discover Stores" },
] as const;

/**
 * Marketplace navigation.
 *
 * Gains a border and backdrop blur once the page scrolls, so it reads as a
 * floating layer over content without taking extra height. The mobile drawer
 * staggers its links in, and closes on navigation.
 */
export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();
  const { scrollY } = useScroll();

  useMotionValueEvent(scrollY, "change", (latest) => {
    setScrolled(latest > 8);
  });

  // Close the drawer whenever the route changes.
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 transition-[background-color,border-color,backdrop-filter] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
        scrolled
          ? "border-b border-neutral-200 bg-canvas/85 backdrop-blur-xl"
          : "border-b border-ink/15 bg-canvas",
      )}
    >
      <div className="page-shell flex h-[4.5rem] items-center gap-2 lg:h-[5.25rem] xl:gap-4">
        <Logo className="shrink-0" />

        <nav
          aria-label="Primary"
          className="ml-3 hidden shrink-0 items-center gap-4 xl:ml-6 xl:gap-7 lg:flex"
        >
          {PRIMARY_LINKS.map((link) => (
            <NavLink key={link.href} href={link.href}>
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="tr-header-search ml-auto hidden min-w-0 lg:block">
          <SearchField />
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-0 sm:gap-1 lg:ml-2 lg:gap-2">
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="hidden border-[1.5px] border-ink px-4 text-ink hover:bg-lime xl:inline-flex"
          >
            <Link href="/sell">Become a Seller</Link>
          </Button>

          <Button
            asChild
            variant="ghost"
            size="icon"
            className="hidden sm:inline-flex"
          >
            <Link href="/account/wishlist" aria-label="Wishlist">
              <Heart className="h-4.5 w-4.5" aria-hidden="true" />
            </Link>
          </Button>

          <AccountMenu />
          <CartButton />

          {/* Mobile drawer trigger */}
          <Drawer open={menuOpen} onOpenChange={setMenuOpen}>
            <DrawerTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label={menuOpen ? "Close menu" : "Open menu"}
                aria-expanded={menuOpen}
              >
                <MenuIcon open={menuOpen} />
              </Button>
            </DrawerTrigger>
            <DrawerPresence open={menuOpen}>
              <DrawerContent side="left" title="Menu" hideHeader>
                <MobileMenu />
              </DrawerContent>
            </DrawerPresence>
          </Drawer>
        </div>
      </div>
    </header>
  );
}

/** Hamburger that morphs into a close icon. */
function MenuIcon({ open }: { open: boolean }) {
  return (
    <span
      className="relative grid h-4.5 w-4.5 place-items-center"
      aria-hidden="true"
    >
      <motion.span
        animate={{ opacity: open ? 0 : 1, rotate: open ? -90 : 0 }}
        transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
        className="absolute"
      >
        <Menu className="h-4.5 w-4.5" />
      </motion.span>
      <motion.span
        animate={{ opacity: open ? 1 : 0, rotate: open ? 0 : 90 }}
        transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
        className="absolute"
      >
        <X className="h-4.5 w-4.5" />
      </motion.span>
    </span>
  );
}

/**
 * The account menu, which reflects whether anyone is signed in.
 *
 * It used to be a fixed list offering "Log in" and "Create an account" to
 * everybody, including a visitor who was already signed in -- and it offered
 * no way to sign out at all, because nothing in this app called
 * `authApi.logout`.
 *
 * While the session is still being read it shows neither state. Guessing
 * "signed out" for the moment it takes the API to answer is how a signed-in
 * visitor gets told to log in.
 */
function AccountMenu() {
  const { user, isSignedIn, isPending } = useCurrentUser();
  const refreshCurrentUser = useRefreshCurrentUser();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    try {
      await authApi.logout();
    } finally {
      // Whether or not the call succeeded, stop claiming to know who this is:
      // re-reading the session is what decides, not this handler.
      await refreshCurrentUser();
      setSigningOut(false);
      router.push("/");
      router.refresh();
    }
  }

  const name = [user?.firstName, user?.lastName].filter(Boolean).join(" ");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Account menu">
          <User className="h-4.5 w-4.5" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>
          {isSignedIn ? name || "Your account" : "Account"}
        </DropdownMenuLabel>

        {!isPending && !isSignedIn && (
          <>
            <DropdownMenuItem asChild>
              <Link href="/login">
                <LogIn className="h-4 w-4" aria-hidden="true" />
                Log in
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/register">Create an account</Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}

        {isSignedIn && (
          <>
            <DropdownMenuItem asChild>
              <Link href="/account">
                <User className="h-4 w-4" aria-hidden="true" />
                Profile
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/account/orders">
                <Package className="h-4 w-4" aria-hidden="true" />
                Orders
              </Link>
            </DropdownMenuItem>
          </>
        )}

        <DropdownMenuItem asChild>
          <Link href="/account/wishlist">
            <Heart className="h-4 w-4" aria-hidden="true" />
            Wishlist
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />

        <DropdownMenuItem asChild>
          <Link href={user?.sellerProfile ? config.sellerPortalUrl : "/sell"}>
            <Store className="h-4 w-4" aria-hidden="true" />
            {user?.sellerProfile ? "Your store" : "Become a seller"}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/help">
            <HelpCircle className="h-4 w-4" aria-hidden="true" />
            Help centre
          </Link>
        </DropdownMenuItem>

        {isSignedIn && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={(event) => {
                event.preventDefault();
                void signOut();
              }}
              disabled={signingOut}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {signingOut ? "Logging out…" : "Log out"}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const MOBILE_LINKS = [
  { href: "/products", label: "Explore", icon: LayoutGrid },
  { href: "/categories", label: "Categories", icon: LayoutGrid },
  { href: "/stores", label: "Discover Stores", icon: Store },
  { href: "/account/orders", label: "My orders", icon: Package },
  { href: "/account/wishlist", label: "Wishlist", icon: Heart },
  { href: "/account", label: "Account", icon: User },
  { href: "/help", label: "Help centre", icon: HelpCircle },
] as const;

function MobileMenu() {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 py-6">
        <Logo />
      </div>

      <div className="px-5 pb-2">
        <SearchField expandOnFocus={false} />
      </div>

      <motion.nav
        aria-label="Mobile"
        initial="hidden"
        animate="visible"
        variants={{
          hidden: {},
          visible: {
            transition: { staggerChildren: 0.035, delayChildren: 0.05 },
          },
        }}
        className="flex flex-col gap-1 px-2 py-4"
      >
        {MOBILE_LINKS.map(({ href, label, icon: Icon }) => (
          <motion.div
            key={href}
            variants={{
              hidden: { opacity: 0, x: -10 },
              visible: { opacity: 1, x: 0 },
            }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            <Link
              href={href}
              className="flex items-center gap-3 rounded-md px-3 py-3 text-base font-bold tracking-tight text-ink transition-colors hover:bg-lilac"
            >
              <Icon
                className="h-4.5 w-4.5 text-neutral-500"
                aria-hidden="true"
              />
              {label}
            </Link>
          </motion.div>
        ))}
      </motion.nav>

      <div className="mt-auto border-t border-neutral-200 p-5">
        <Button asChild block>
          <Link href="/sell">Start selling</Link>
        </Button>
        <p className="mt-3 text-center text-xs text-neutral-500">
          Open your own store in minutes.
        </p>
      </div>
    </div>
  );
}
