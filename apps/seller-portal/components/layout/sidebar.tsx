"use client";

import { Button, cn } from "@marketplace/ui";
import { motion } from "framer-motion";
import { ExternalLink } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { config } from "../../lib/config";
import { SELLER_SECTIONS } from "./seller-nav";

/**
 * Seller portal sidebar.
 *
 * The active item is marked by a single shared-layout pill that slides between
 * entries, so moving between sections reads as one continuous indicator rather
 * than a highlight blinking out and in.
 */
export function SidebarContent({
  storeName,
  storeUsername,
  onNavigate,
}: {
  storeName?: string;
  storeUsername?: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col">
      <div className="px-4 py-5">
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center gap-2.5"
          aria-label="Trinklin Seller home"
        >
          <Image
            src="/trinklin/logo/trinklin-ink.svg"
            alt="Trinklin"
            width={88}
            height={22}
            className="h-5.5 w-auto"
          />
        </Link>
        {storeName ? (
          <p className="mt-2 truncate text-xs font-medium text-neutral-600">
            {storeName}
          </p>
        ) : null}
        {storeUsername ? (
          <p className="truncate text-xs text-neutral-400">@{storeUsername}</p>
        ) : null}
      </div>

      <nav aria-label="Seller sections" className="flex-1 px-2">
        <ul className="space-y-0.5">
          {SELLER_SECTIONS.map((section) => (
            <li key={section.href}>
              <SidebarLink
                href={section.href}
                label={section.label}
                icon={section.icon}
                active={pathname.startsWith(section.href)}
                onNavigate={onNavigate}
              />
            </li>
          ))}
        </ul>
      </nav>

      {storeUsername ? (
        <div className="border-t border-neutral-200 p-4">
          <Button asChild variant="outline" size="sm" block>
            <a
              href={config.storefrontUrl(storeUsername)}
              target="_blank"
              rel="noreferrer noopener"
            >
              View storefront
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function SidebarLink({
  href,
  label,
  icon: Icon,
  active,
  onNavigate,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors duration-150",
        active ? "text-ink" : "text-neutral-500 hover:text-ink",
      )}
    >
      {active ? (
        <motion.span
          layoutId="seller-sidebar-active"
          className="absolute inset-0 -z-10 rounded-md bg-lime/35"
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        />
      ) : null}
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      {label}
    </Link>
  );
}
