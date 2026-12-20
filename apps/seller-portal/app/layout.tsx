import "./globals.css";
import type { ReactNode } from "react";
import Link from "next/link";
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <aside>
          <strong>Seller</strong>
          <nav>
            <Link href="/products">Products</Link>
            <Link href="/orders">Orders</Link>
            <Link href="/customers">Customers</Link>
            <Link href="/settings">Settings</Link>
          </nav>
        </aside>
        <main>{children}</main>
      </body>
    </html>
  );
}
