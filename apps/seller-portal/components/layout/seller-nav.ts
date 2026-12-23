import type { LucideIcon } from "lucide-react";
import { Boxes, Receipt, Settings, Users } from "lucide-react";

/**
 * The seller portal's navigation tabs.
 *
 * Exactly four sections: Products, Orders, Customers, Settings.
 * Brand and storefront customisation is accessible within Settings.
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
    href: "/settings",
    label: "Settings",
    icon: Settings,
    description: "Store identity, appearance and publishing",
  },
];
