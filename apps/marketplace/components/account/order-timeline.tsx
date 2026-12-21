"use client";

import type { OrderTimelineEntry } from "@marketplace/types";
import { cn } from "@marketplace/ui";
import { motion } from "framer-motion";
import { Check, X } from "lucide-react";
import { formatDateTime } from "../../lib/format";
import { ORDER_STATUS } from "./order-status-badge";

/**
 * Visual order timeline.
 *
 * Shows the whole journey, with stages the order has not reached rendered as
 * pending rather than hidden — so a customer can see what is still to come.
 * The connecting line fills in as stages complete.
 */
export function OrderTimeline({
  timeline,
}: {
  timeline: OrderTimelineEntry[];
}) {
  const completedCount = timeline.filter((entry) => entry.occurredAt).length;
  const progress =
    timeline.length > 1
      ? Math.max(0, completedCount - 1) / (timeline.length - 1)
      : 0;

  return (
    <ol className="relative">
      {/* Track */}
      <span
        aria-hidden="true"
        className="absolute bottom-4 left-[0.6875rem] top-4 w-px bg-neutral-200"
      />
      <motion.span
        aria-hidden="true"
        initial={{ scaleY: 0 }}
        animate={{ scaleY: progress }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="absolute bottom-4 left-[0.6875rem] top-4 w-px origin-top bg-ink"
      />

      {timeline.map((entry, index) => {
        const done = Boolean(entry.occurredAt);
        const cancelled = entry.status === "CANCELLED";
        const isCurrent =
          done && !timeline.slice(index + 1).some((later) => later.occurredAt);

        return (
          <li key={entry.status} className="relative flex gap-4 pb-7 last:pb-0">
            <motion.span
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{
                duration: 0.25,
                delay: index * 0.05,
                ease: [0.22, 1, 0.36, 1],
              }}
              aria-hidden="true"
              className={cn(
                "relative z-10 mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border-2",
                cancelled
                  ? "border-danger bg-danger text-white"
                  : done
                    ? "border-ink bg-ink text-canvas"
                    : "border-neutral-300 bg-canvas",
              )}
            >
              {cancelled ? (
                <X className="h-3 w-3" strokeWidth={3} />
              ) : done ? (
                <Check className="h-3 w-3" strokeWidth={3} />
              ) : null}
            </motion.span>

            <div className="min-w-0 pt-0.5">
              <p
                className={cn(
                  "text-sm font-medium",
                  done ? "text-ink" : "text-neutral-400",
                )}
              >
                {ORDER_STATUS[entry.status].label}
                {isCurrent && !cancelled ? (
                  <span className="ml-2 rounded-sm bg-lime px-1.5 py-0.5 text-[0.625rem] font-medium uppercase tracking-wide text-ink">
                    Current
                  </span>
                ) : null}
              </p>
              {entry.occurredAt ? (
                <p className="mt-0.5 text-xs tabular-nums text-neutral-500">
                  {formatDateTime(entry.occurredAt)}
                </p>
              ) : (
                <p className="mt-0.5 text-xs text-neutral-400">Not yet</p>
              )}
              {entry.note ? (
                <p className="mt-1.5 text-xs leading-relaxed text-neutral-500">
                  {entry.note}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
