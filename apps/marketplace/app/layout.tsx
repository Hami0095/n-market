import "./globals.css";
import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { ReactNode } from "react";
import { SiteFooter } from "../components/layout/site-footer";
import { SiteHeader } from "../components/layout/site-header";
import { MobileTabBar } from "../components/layout/mobile-tab-bar";
import { CookieNotice } from "../components/layout/cookie-notice";
import { Providers } from "./providers";
import { config } from "../lib/config";

export const metadata: Metadata = {
  /**
   * Resolves every relative URL in this file and in each page's own metadata.
   * Without it Next warns at build and resolves them against localhost, so a
   * shared link renders a preview card with a broken image -- which is how
   * growth through sellers pasting their shop link into Instagram and
   * WhatsApp quietly fails.
   */
  metadataBase: new URL(config.siteUrl),
  alternates: { canonical: "/" },
  title: {
    default: "Trinklin | Discover independent shops",
    template: "%s · Trinklin",
  },
  description:
    "Explore independent shops, check prices and review payment options. Share your own shop with a single link.",
  icons: {
    icon: [
      { url: "/trinklin/web/favicon.ico" },
      { url: "/trinklin/web/app.svg", type: "image/svg+xml" },
      { url: "/trinklin/web/icon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: { url: "/trinklin/web/icon-180.png" },
  },
  manifest: "/trinklin/web/site.webmanifest",
  openGraph: {
    siteName: "Trinklin",
    title: "Trinklin | Finds worth sharing.",
    description: "Explore independent shops or share your own.",
    type: "website",
    images: [
      {
        url: "/trinklin/web/share.png",
        alt: "Trinklin — Finds worth sharing.",
      },
    ],
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#251337",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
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
          <div className="flex min-h-dvh flex-col">
            <SiteHeader />
            {/* Bottom padding clears the mobile tab bar. */}
            <main id="main" className="flex-1 pb-20 lg:pb-0">
              {children}
            </main>
            <SiteFooter />
          </div>
          <MobileTabBar />
          <CookieNotice />
        </Providers>
      </body>
    </html>
  );
}
