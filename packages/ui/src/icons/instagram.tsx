import type { SVGProps } from "react";

/**
 * Instagram glyph.
 *
 * Drawn locally because lucide-react v1 removed brand icons. Kept to the same
 * 24×24 grid and `currentColor` stroke convention as the lucide set, so it
 * sits correctly beside the other icons.
 */
export function InstagramGlyph(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}
