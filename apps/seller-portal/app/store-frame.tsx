"use client";

import { useQuery } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { PortalShell } from "../components/layout/portal-shell";
import { sellerApi } from "../lib/api";

/**
 * Loads the signed-in seller's store once and supplies it to the shell.
 *
 * Onboarding is shown without the portal chrome, since the seller has no store
 * to navigate yet.
 */
export function StoreFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isOnboarding = pathname.startsWith("/onboarding");

  const { data } = useQuery({
    queryKey: ["seller-store"],
    queryFn: () => sellerApi.getMyStore(),
    enabled: !isOnboarding,
    staleTime: 60_000,
    retry: false,
  });

  if (isOnboarding) {
    return <main id="main">{children}</main>;
  }

  return (
    <PortalShell storeName={data?.name} storeUsername={data?.username}>
      {children}
    </PortalShell>
  );
}
