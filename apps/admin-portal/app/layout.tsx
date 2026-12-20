import "./globals.css";
import type { ReactNode } from "react";
import Link from "next/link";
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <aside>
          <strong>Platform admin</strong>
          <nav>
            <Link href="/sellers">Sellers</Link>
            <Link href="/categories">Categories</Link>
            <Link href="/moderation">Moderation</Link>
            <Link href="/orders">Orders</Link>
            <Link href="/configuration">Configuration</Link>
          </nav>
        </aside>
        <main>{children}</main>
      </body>
    </html>
  );
}
