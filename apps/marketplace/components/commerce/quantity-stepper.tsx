"use client";

import { Button, cn } from "@marketplace/ui";
import { Minus, Plus } from "lucide-react";

/** Accessible quantity control. Clamped to the stock the server reported. */
export function QuantityStepper({
  value,
  max,
  min = 1,
  onChange,
  size = "md",
  label = "Quantity",
}: {
  value: number;
  max: number;
  min?: number;
  onChange: (next: number) => void;
  size?: "sm" | "md";
  label?: string;
}) {
  const buttonSize = size === "sm" ? "icon-sm" : "icon";

  return (
    <div
      className={cn(
        "inline-flex items-center rounded-md border border-neutral-300 bg-surface",
        size === "sm" ? "h-8" : "h-11",
      )}
    >
      <Button
        variant="ghost"
        size={buttonSize}
        aria-label={`Decrease ${label.toLowerCase()}`}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
        className="rounded-r-none"
      >
        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
      <span
        aria-live="polite"
        className={cn(
          "min-w-9 text-center text-sm font-medium tabular-nums",
          size === "sm" && "min-w-7 text-xs",
        )}
      >
        <span className="sr-only">{label}: </span>
        {value}
      </span>
      <Button
        variant="ghost"
        size={buttonSize}
        aria-label={`Increase ${label.toLowerCase()}`}
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        className="rounded-l-none"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
    </div>
  );
}
