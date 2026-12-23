import "./globals.css";
import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { ReactNode } from "react";
import { Providers } from "./providers";
import { StoreFrame } from "./store-frame";

export const metadata: Metadata = {
  title: { default: "Trinklin Seller", template: "%s · Trinklin Seller" },
  description:
    "Manage your Trinklin shop: products, orders, customers and storefront.",
  robots: { index: false, follow: false },
  icons: {
    icon: [
      { url: "/trinklin/web/favicon.ico" },
      { url: "/trinklin/web/app.svg", type: "image/svg+xml" },
    ],
    apple: { url: "/trinklin/web/icon-180.png" },
  },
};

export const viewport: Viewport = {
  themeColor: "#251337",
  width: "device-width",
  initialScale: 1,
};

export default function SellerLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} ${GeistMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-dvh antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-ink focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-canvas"
        >
          Skip to content
        </a>
        <Providers>
          <StoreFrame>{children}</StoreFrame>
        </Providers>
      </body>
    </html>
  );
}
