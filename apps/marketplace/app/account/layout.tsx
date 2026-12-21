import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AccountShell } from "../../components/account/account-shell";

export const metadata: Metadata = {
  title: { default: "Your account", template: "%s · Your account" },
  robots: { index: false, follow: false },
};

/** Account pages are per-user; never prerender them. */
export const dynamic = "force-dynamic";

export default function AccountLayout({ children }: { children: ReactNode }) {
  return <AccountShell>{children}</AccountShell>;
}
