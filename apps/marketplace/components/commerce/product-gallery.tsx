"use client";

import type { ProductImage } from "@marketplace/types";
import { cn } from "@marketplace/ui";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

/**
 * Product image gallery.
 *
 * Images crossfade rather than slide, so switching views (or changing a
 * variant) never looks like a page change. Thumbnails are real buttons so the
 * gallery works from the keyboard; on mobile the main image swipes via the
 * arrow controls.
 */
export function ProductGallery({
  images,
  productName,
  className,
}: {
  images: ProductImage[];
  productName: string;
  className?: string;
}) {
  const [index, setIndex] = useState(0);
  const active = images[index];

  if (images.length === 0) {
    return (
      <div
        className={cn(
          "grid aspect-[4/5] place-items-center rounded-lg bg-neutral-100 text-sm text-neutral-400",
          className,
        )}
      >
        No images yet
      </div>
    );
  }

  function step(direction: 1 | -1) {
    setIndex(
      (current) => (current + direction + images.length) % images.length,
    );
  }

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="group relative aspect-[4/5] overflow-hidden rounded-lg bg-neutral-100">
        <AnimatePresence initial={false} mode="popLayout">
          {active ? (
            <motion.div
              key={active.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
              className="absolute inset-0"
            >
              <Image
                src={active.url}
                alt={active.alt || productName}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
              />
            </motion.div>
          ) : null}
        </AnimatePresence>

        {images.length > 1 ? (
          <>
            <GalleryArrow
              direction="prev"
              onClick={() => step(-1)}
              className="left-3"
            />
            <GalleryArrow
              direction="next"
              onClick={() => step(1)}
              className="right-3"
            />
            <p
              aria-live="polite"
              className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-ink/70 px-2.5 py-1 text-[0.6875rem] font-medium tabular-nums text-canvas backdrop-blur-sm"
            >
              {index + 1} / {images.length}
            </p>
          </>
        ) : null}
      </div>

      {images.length > 1 ? (
        <ul className="scroll-rail flex gap-2.5 overflow-x-auto pb-1">
          {images.map((image, imageIndex) => (
            <li key={image.id}>
              <button
                type="button"
                onClick={() => setIndex(imageIndex)}
                aria-label={`View image ${imageIndex + 1} of ${images.length}`}
                aria-current={imageIndex === index ? "true" : undefined}
                className={cn(
                  "relative h-20 w-16 shrink-0 overflow-hidden rounded-md bg-neutral-100",
                  "transition-[border-color,opacity] duration-200",
                  "border-2",
                  imageIndex === index
                    ? "border-ink"
                    : "border-transparent opacity-65 hover:opacity-100",
                )}
              >
                <Image
                  src={image.url}
                  alt=""
                  fill
                  sizes="64px"
                  className="object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function GalleryArrow({
  direction,
  onClick,
  className,
}: {
  direction: "prev" | "next";
  onClick: () => void;
  className?: string;
}) {
  const Icon = direction === "prev" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={direction === "prev" ? "Previous image" : "Next image"}
      className={cn(
        "absolute top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-surface/90 text-ink shadow-subtle backdrop-blur-sm",
        "transition-opacity duration-200",
        "lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100",
        className,
      )}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}
