import type { LucideIcon } from "lucide-react";
import { Boxes, Images, Palette, Receipt, Settings, Users } from "lucide-react";

/**
 * The seller portal's navigation.
 *
 * There are exactly six sections. This is a working tool, not an analytics
 * product — do not add a "Dashboard", "Analytics" or "Insights" entry here.
 * The overview at `/` is reachable from the logo and the Home item only.
 *
 * Content is its own section rather than a tab under Products because it is
 * not catalogue: a post is pictures and words that link to products, and for a
 * seller who came from Instagram it is where most of their work already lives.
 */
export const SELLER_SECTIONS: Array<{
  href: string;
  label: string;
  icon: LucideIcon;
  description: string;
}> = [
  {
    href: "/products",
    label: "Products",
    icon: Boxes,
    description: "Your catalogue, drafts and Instagram imports",
  },
  {
    href: "/content",
    label: "Content",
    icon: Images,
    description: "Your Instagram posts, and what each one sells",
  },
  {
    href: "/orders",
    label: "Orders",
    icon: Receipt,
    description: "Accept, pack and dispatch",
  },
  {
    href: "/customers",
    label: "Customers",
    icon: Users,
    description: "Who buys from you, and what they bought",
  },
  {
    href: "/settings/brand",
    label: "Storefront",
    icon: Palette,
    description: "Theme, brand colours and your homepage",
  },
  {
    href: "/settings",
    label: "Settings",
    icon: Settings,
    description: "Store identity, appearance and publishing",
  },
];
