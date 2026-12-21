"use client";

import { cn, toast } from "@marketplace/ui";
import { motion, useReducedMotion } from "framer-motion";
import { Heart } from "lucide-react";
import { useWishlist } from "../../lib/state/wishlist";

/**
 * Wishlist heart.
 *
 * The icon fills and gives a single small pop on add — no bouncing. On touch
 * devices it is always visible; on pointer devices the parent card may reveal
 * it on hover.
 */
export function WishlistButton({
  productId,
  productName,
  className,
  tone = "surface",
}: {
  productId: string;
  productName: string;
  className?: string;
  tone?: "surface" | "ghost";
}) {
  const { hasProduct, toggleProduct, ready } = useWishlist();
  const prefersReduced = useReducedMotion();
  const saved = ready && hasProduct(productId);

  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={
        saved
          ? `Remove ${productName} from wishlist`
          : `Save ${productName} to wishlist`
      }
      onClick={(event) => {
        // The card is usually a link — do not navigate on a wishlist tap.
        event.preventDefault();
        event.stopPropagation();
        const added = toggleProduct(productId);
        toast.success(added ? "Saved to wishlist" : "Removed from wishlist", {
          description: productName,
        });
      }}
      className={cn(
        "grid h-9 w-9 place-items-center rounded-full transition-colors duration-150",
        tone === "surface"
          ? "bg-surface/90 text-ink shadow-subtle backdrop-blur-sm hover:bg-surface"
          : "text-neutral-500 hover:bg-neutral-100 hover:text-ink",
        className,
      )}
    >
      <motion.span
        key={saved ? "on" : "off"}
        initial={prefersReduced || !saved ? false : { scale: 0.7 }}
        animate={{ scale: 1 }}
        transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
      >
        <Heart
          className={cn("h-4 w-4", saved && "fill-ink text-ink")}
          aria-hidden="true"
        />
      </motion.span>
    </button>
  );
}
