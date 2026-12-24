import type { LucideIcon } from "lucide-react";
import { Boxes, Images, Receipt, Settings, Users, Wallet } from "lucide-react";

/**
 * The seller portal's navigation tabs.
 *
 * Six sections: Products, Content, Orders, Customers, Billing, Settings.
 * Content is its own section — a post is pictures and words that link to
 * products, and for a seller who came from Instagram it is where most of
 * their work already lives.
 * Do not add a "Dashboard", "Analytics", "Home", or "Insights" entry.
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
    href: "/billing",
    label: "Billing",
    icon: Wallet,
    description: "Your weekly statements and what you owe",
  },
  {
    href: "/settings",
    label: "Settings",
    icon: Settings,
    description: "Store identity, appearance and publishing",
  },
];
