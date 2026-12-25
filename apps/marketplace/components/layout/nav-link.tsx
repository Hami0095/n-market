"use client";

import { cn } from "@marketplace/ui";
import { motion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Primary navigation link with a shared-layout active indicator, so the
 * underline travels between items rather than being redrawn.
 */
export function NavLink({
  href,
  children,
  exact = false,
}: {
  href: string;
  children: ReactNode;
  exact?: boolean;
}) {
  const pathname = usePathname();
  const isActive = exact ? pathname === href : pathname.startsWith(href);

  return (
    <Link
      href={href}
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "relative py-1.5 text-[0.9375rem] font-bold tracking-tight transition-colors duration-150",
        isActive ? "text-ink" : "text-ink hover:underline hover:underline-offset-4",
      )}
    >
      {children}
      {isActive ? (
        <motion.span
          layoutId="primary-nav-indicator"
          className="absolute -bottom-0.5 left-0 right-0 h-1 rounded-full bg-coral"
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        />
      ) : null}
    </Link>
  );
}
