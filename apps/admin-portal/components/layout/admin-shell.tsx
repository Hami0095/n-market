"use client";

import {
  Button,
  Drawer,
  DrawerContent,
  DrawerPresence,
  DrawerTrigger,
  cn,
} from "@marketplace/ui";
import { motion } from "framer-motion";
import { Menu, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ADMIN_GROUPS, ADMIN_SECTIONS } from "./admin-nav";

/**
 * Admin frame.
 *
 * Runs a charcoal sidebar rather than the seller portal's light one, so it is
 * visually obvious at a glance which tool you are in.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <div className="flex min-h-dvh">
      <aside className="hidden w-60 shrink-0 bg-charcoal lg:block">
        <div className="sticky top-0 h-dvh overflow-y-auto">
          <AdminSidebar />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-neutral-200 bg-canvas/90 px-4 backdrop-blur-xl lg:hidden">
          <Drawer open={open} onOpenChange={setOpen}>
            <DrawerTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Open navigation">
                <Menu className="h-4.5 w-4.5" aria-hidden="true" />
              </Button>
            </DrawerTrigger>
            <DrawerPresence open={open}>
              <DrawerContent
                side="left"
                title="Administration"
                hideHeader
                className="bg-charcoal"
              >
                <AdminSidebar onNavigate={() => setOpen(false)} />
              </DrawerContent>
            </DrawerPresence>
          </Drawer>
          <span className="text-sm font-medium">Administration</span>
        </header>

        <main id="main" className="min-w-0 flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}

function AdminSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col text-canvas">
      <div className="px-5 py-5">
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center gap-2.5 text-sm font-medium"
        >
          <span
            aria-hidden="true"
            className="grid h-7 w-7 place-items-center rounded-md bg-violet text-white"
          >
            <ShieldCheck className="h-4 w-4" />
          </span>
          Administration
        </Link>
        <p className="mt-1 pl-9.5 text-xs text-canvas/50">
          Platform operations
        </p>
      </div>

      <nav aria-label="Administration" className="flex-1 px-2 pb-4">
        {ADMIN_GROUPS.map((group) => {
          const sections = ADMIN_SECTIONS.filter(
            (section) => section.group === group,
          );
          if (sections.length === 0) return null;

          return (
            <div key={group} className="mb-4">
              <h2 className="px-3 pb-1.5 text-overline font-medium uppercase tracking-[0.14em] text-canvas/40">
                {group}
              </h2>
              <ul className="space-y-0.5">
                {sections.map(({ href, label, icon: Icon }) => {
                  const active =
                    href === "/" ? pathname === "/" : pathname.startsWith(href);
                  return (
                    <li key={href}>
                      <Link
                        href={href}
                        onClick={onNavigate}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "relative flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors duration-150",
                          active
                            ? "text-canvas"
                            : "text-canvas/55 hover:text-canvas",
                        )}
                      >
                        {active ? (
                          <motion.span
                            layoutId="admin-sidebar-active"
                            className="absolute inset-0 -z-10 rounded-md bg-canvas/10"
                            transition={{
                              duration: 0.25,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                          />
                        ) : null}
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-canvas/10 px-5 py-4">
        <p className="text-xs leading-relaxed text-canvas/40">
          Actions here affect live sellers and customers.
        </p>
      </div>
    </div>
  );
}

/** Standard page heading for admin sections. */
export function AdminHeading({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="max-w-2xl">
        <h1 className="text-title font-medium tracking-tight">{title}</h1>
        {description ? (
          <p className="mt-1.5 text-sm leading-relaxed text-neutral-500">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}
