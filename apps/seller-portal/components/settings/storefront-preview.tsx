"use client";

import type { PublicStore, StoreAppearance } from "@marketplace/types";
import { cn } from "@marketplace/ui";
import { AnimatePresence, motion } from "framer-motion";
import { Monitor, Smartphone } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { buildStoreTheme } from "../../lib/storefront/theme";

/**
 * Live storefront preview.
 *
 * Renders the seller's real storefront data under the appearance they are
 * currently editing, and updates in place — no reload, no refetch. Because the
 * theme is delivered as CSS custom properties and the elements that consume
 * them carry transitions, a colour, font, radius or layout change eases into
 * place rather than snapping.
 */
export function StorefrontPreview({
  store,
  appearance,
}: {
  store: Pick<
    PublicStore,
    "name" | "username" | "bio" | "logoUrl" | "coverImageUrl"
  >;
  appearance: StoreAppearance;
}) {
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");

  const columns = device === "mobile" ? 2 : appearance.productGridColumns;

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-neutral-500">Live preview</p>
        <div
          role="group"
          aria-label="Preview device"
          className="inline-flex rounded-md border border-neutral-300 bg-surface p-0.5"
        >
          {(
            [
              ["desktop", Monitor, "Desktop"],
              ["mobile", Smartphone, "Mobile"],
            ] as const
          ).map(([value, Icon, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={device === value}
              onClick={() => setDevice(value)}
              className={cn(
                "relative grid h-7 w-8 place-items-center rounded-sm text-neutral-500 transition-colors duration-150",
                device === value && "text-ink",
              )}
            >
              {device === value ? (
                <motion.span
                  layoutId="preview-device"
                  className="absolute inset-0 rounded-sm bg-neutral-100"
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                />
              ) : null}
              <Icon className="relative h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only">{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div
        className={cn(
          "mx-auto overflow-hidden rounded-lg border border-neutral-300 shadow-raised",
          "motion-safe:transition-[max-width] motion-safe:duration-400 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]",
          device === "mobile" ? "max-w-[22rem]" : "max-w-full",
        )}
      >
        {/* Browser chrome, so the preview reads as a real page. */}
        <div className="flex items-center gap-2 border-b border-neutral-200 bg-neutral-100 px-3 py-2">
          <span className="flex gap-1" aria-hidden="true">
            {["#E6E6DE", "#E6E6DE", "#E6E6DE"].map((color, index) => (
              <span
                key={index}
                className="h-2 w-2 rounded-full"
                style={{ background: color }}
              />
            ))}
          </span>
          <span className="truncate text-[0.625rem] text-neutral-500">
            /store/{store.username || "your-handle"}
          </span>
        </div>

        <div
          style={buildStoreTheme(appearance)}
          className={cn(
            "bg-[var(--store-bg)] text-[var(--store-fg)]",
            "font-[family-name:var(--store-font)]",
            "motion-safe:transition-[background-color,color] motion-safe:duration-400 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]",
          )}
        >
          {/* Cover */}
          <div
            className="relative w-full overflow-hidden bg-[var(--store-surface)]"
            style={{ aspectRatio: "var(--store-cover-aspect)" }}
          >
            <AnimatePresence initial={false} mode="popLayout">
              {store.coverImageUrl ? (
                <motion.div
                  key={store.coverImageUrl}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
                  className="absolute inset-0"
                >
                  <Image
                    src={store.coverImageUrl}
                    alt=""
                    fill
                    sizes="600px"
                    className="object-cover"
                  />
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          <div className="px-4 pb-6">
            {/* Identity */}
            <div className="-mt-7 flex items-end gap-3">
              <div
                className={cn(
                  "relative h-14 w-14 shrink-0 overflow-hidden border-2 border-[var(--store-bg)] bg-[var(--store-surface)]",
                  "rounded-[var(--store-radius)]",
                  "motion-safe:transition-[border-radius,border-color] motion-safe:duration-400",
                )}
              >
                {store.logoUrl ? (
                  <Image
                    src={store.logoUrl}
                    alt=""
                    fill
                    sizes="56px"
                    className="object-cover"
                  />
                ) : (
                  <span className="grid h-full place-items-center text-xs font-medium">
                    {(store.name || "??").slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              <div className="min-w-0 pb-0.5">
                <h3
                  className={cn(
                    "truncate text-base",
                    "tracking-[var(--store-tracking)]",
                    "font-[weight:var(--store-heading-weight)]",
                    "[text-transform:var(--store-heading-transform)]",
                    "motion-safe:transition-[letter-spacing,font-weight] motion-safe:duration-300",
                  )}
                >
                  {store.name || "Your store name"}
                </h3>
                <p className="truncate text-[0.6875rem] text-[var(--store-muted)]">
                  @{store.username || "your-handle"}
                </p>
              </div>
            </div>

            {store.bio ? (
              <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[var(--store-muted)]">
                {store.bio}
              </p>
            ) : null}

            {/* Buttons, in the seller's own brand colours */}
            <div className="mt-4 flex gap-2">
              <span
                className={cn(
                  "inline-flex h-8 items-center px-3 text-[0.6875rem] font-medium",
                  "rounded-[var(--store-radius)]",
                  "bg-[var(--store-primary)] text-[var(--store-primary-fg)]",
                  "motion-safe:transition-[background-color,color,border-radius] motion-safe:duration-400",
                )}
              >
                Shop now
              </span>
              <span
                className={cn(
                  "inline-flex h-8 items-center px-3 text-[0.6875rem] font-medium",
                  "rounded-[var(--store-radius)] border border-[var(--store-border)]",
                  "motion-safe:transition-[border-color,border-radius] motion-safe:duration-400",
                )}
              >
                Save store
              </span>
            </div>

            {/* Product grid */}
            <div
              className={cn(
                "mt-5 grid",
                columns === 2
                  ? "grid-cols-2"
                  : columns === 3
                    ? "grid-cols-3"
                    : "grid-cols-4",
                "motion-safe:transition-[gap] motion-safe:duration-400",
              )}
              style={{ gap: "var(--store-grid-gap)" }}
            >
              {Array.from({ length: columns * 2 }, (_, index) => (
                <motion.div key={index} layout>
                  <div
                    className={cn(
                      "aspect-[4/5] bg-[var(--store-surface)]",
                      "rounded-[var(--store-radius)] shadow-[var(--store-shadow)]",
                      "border border-[var(--store-border)]",
                      "motion-safe:transition-[border-radius,box-shadow,background-color,border-color] motion-safe:duration-400",
                    )}
                  />
                  <div className="mt-1.5 space-y-1">
                    <div className="h-1.5 w-4/5 rounded-full bg-[var(--store-border)]" />
                    <div className="h-1.5 w-1/2 rounded-full bg-[var(--store-border)]" />
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <p className="mt-3 text-center text-[0.6875rem] leading-relaxed text-neutral-500">
        Changes here are not saved until you press Save.
      </p>
    </div>
  );
}
