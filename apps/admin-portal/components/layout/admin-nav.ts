import type { LucideIcon } from "lucide-react";
import {
  FolderTree,
  HandHelping,
  Gauge,
  Receipt,
  Scale,
  ShieldCheck,
  Store,
  Users,
} from "lucide-react";

/**
 * Admin navigation.
 *
 * Deliberately separate from the seller portal's: the two apps serve different
 * people with different authority, and must never look interchangeable.
 */
export const ADMIN_SECTIONS: Array<{
  href: string;
  label: string;
  icon: LucideIcon;
  group: "Oversight" | "Marketplace" | "Platform";
}> = [
  { href: "/", label: "Overview", icon: Gauge, group: "Oversight" },
  { href: "/sellers", label: "Sellers", icon: Store, group: "Oversight" },
  {
    href: "/assistance",
    label: "Assisted setup",
    icon: HandHelping,
    group: "Oversight",
  },
  {
    href: "/moderation",
    label: "Moderation",
    icon: ShieldCheck,
    group: "Oversight",
  },
  { href: "/orders", label: "Orders", icon: Receipt, group: "Marketplace" },
  {
    href: "/disputes",
    label: "Disputes & refunds",
    icon: Scale,
    group: "Marketplace",
  },
  {
    href: "/categories",
    label: "Categories",
    icon: FolderTree,
    group: "Marketplace",
  },
  { href: "/settings", label: "Configuration", icon: Users, group: "Platform" },
];

export const ADMIN_GROUPS = ["Oversight", "Marketplace", "Platform"] as const;
