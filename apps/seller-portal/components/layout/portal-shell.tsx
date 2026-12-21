"use client";

import {
  Button,
  Drawer,
  DrawerContent,
  DrawerPresence,
  DrawerTrigger,
} from "@marketplace/ui";
import { Menu } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { SidebarContent } from "./sidebar";

/**
 * Seller portal frame: a fixed sidebar on desktop, a slide-in drawer on
 * mobile. The drawer closes automatically on navigation.
 */
export function PortalShell({
  children,
  storeName,
  storeUsername,
}: {
  children: ReactNode;
  storeName?: string;
  storeUsername?: string;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <div className="flex min-h-dvh">
      <aside className="hidden w-60 shrink-0 border-r border-neutral-200 bg-surface lg:block">
        <div className="sticky top-0 h-dvh">
          <SidebarContent storeName={storeName} storeUsername={storeUsername} />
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
              <DrawerContent side="left" title="Navigation" hideHeader>
                <SidebarContent
                  storeName={storeName}
                  storeUsername={storeUsername}
                  onNavigate={() => setOpen(false)}
                />
              </DrawerContent>
            </DrawerPresence>
          </Drawer>
          <span className="truncate text-sm font-medium">
            {storeName ?? "Your store"}
          </span>
        </header>

        <main id="main" className="min-w-0 flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}

/** Standard page heading used by every seller section. */
export function PageHeading({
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
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}
