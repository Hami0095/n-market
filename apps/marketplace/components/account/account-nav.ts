import type { LucideIcon } from "lucide-react";
import {
  Heart,
  LayoutGrid,
  MapPin,
  Package,
  Shield,
  Store,
  User,
  UserPlus,
} from "lucide-react";

export type AccountSection =
  "overview" | "profile" | "contacts" | "addresses" | "security";

export type AccountNavItem = {
  label: string;
  icon: LucideIcon;
  /** A section of /account, rendered in place. */
  section?: AccountSection;
  /** A separate route under /account. */
  href?: string;
  /** Only shown to users who have a seller profile. */
  sellerOnly?: boolean;
  /** Opens the seller portal, which is a different application. */
  external?: boolean;
};

export type AccountNavGroup = {
  title: string;
  items: AccountNavItem[];
};

/**
 * Account navigation.
 *
 * "Active sessions" is deliberately absent: no endpoint lists or revokes
 * sessions, and a page that cannot do what its label promises is worse than no
 * page at all.
 */
export const ACCOUNT_NAV: AccountNavGroup[] = [
  {
    title: "Personal",
    items: [
      { label: "Overview", icon: LayoutGrid, section: "overview" },
      { label: "Personal information", icon: User, section: "profile" },
      { label: "Email and phone", icon: Shield, section: "contacts" },
      { label: "Delivery addresses", icon: MapPin, section: "addresses" },
    ],
  },
  {
    title: "Shopping",
    items: [
      { label: "My orders", icon: Package, href: "/account/orders" },
      { label: "Wishlist", icon: Heart, href: "/account/wishlist" },
      { label: "Following", icon: UserPlus, href: "/account/following" },
    ],
  },
  {
    title: "Seller",
    items: [
      { label: "My store", icon: Store, sellerOnly: true, external: true },
    ],
  },
  {
    title: "Security",
    items: [{ label: "Password", icon: Shield, section: "security" }],
  },
];

export const SECTION_TITLES: Record<AccountSection, string> = {
  overview: "Overview",
  profile: "Personal information",
  contacts: "Email and phone",
  addresses: "Delivery addresses",
  security: "Password",
};

export function isAccountSection(
  value: string | null,
): value is AccountSection {
  return (
    value === "overview" ||
    value === "profile" ||
    value === "contacts" ||
    value === "addresses" ||
    value === "security"
  );
}
