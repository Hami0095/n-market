import "./globals.css";
import type { ReactNode } from "react";
import Link from "next/link";

export const metadata = {
  title: "Marketplace",
  description: "A multi-seller fashion marketplace",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <strong>MARKETPLACE</strong>
          <nav>
            <Link href="/search">Search</Link>
            <Link href="/categories">Categories</Link>
            <Link href="/cart">Cart</Link>
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
