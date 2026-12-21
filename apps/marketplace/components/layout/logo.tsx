import Link from "next/link";
import { cn } from "@marketplace/ui";

/**
 * Platform wordmark. A lime block paired with the name — deliberately simple,
 * so a seller's own branding is the loudest thing on a storefront page.
 */
export function Logo({
  className,
  tone = "ink",
}: {
  className?: string;
  tone?: "ink" | "canvas";
}) {
  return (
    <Link
      href="/"
      aria-label="Marketplace home"
      className={cn(
        "group inline-flex items-center gap-2 text-base font-medium tracking-tight",
        tone === "ink" ? "text-ink" : "text-canvas",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="grid h-7 w-7 place-items-center rounded-md bg-lime text-ink transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:-rotate-6"
      >
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none">
          <path
            d="M2 5.5h12M4.5 5.5V3.2a3.5 3.5 0 0 1 7 0v2.3M3.2 5.5h9.6l.8 7.3a1 1 0 0 1-1 1.1H3.4a1 1 0 0 1-1-1.1l.8-7.3Z"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span>Marketplace</span>
    </Link>
  );
}
