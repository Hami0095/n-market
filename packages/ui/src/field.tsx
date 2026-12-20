"use client";

import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle } from "lucide-react";
import { useId, type ReactElement, type ReactNode } from "react";
import { cn } from "./lib/cn";
import { Label } from "./label";
import { transitions } from "./motion/variants";

export interface FieldProps {
  label: string;
  /** Rendered with the field's generated id, `aria-invalid` and `aria-describedby`. */
  children: (props: {
    id: string;
    "aria-invalid": boolean;
    "aria-describedby": string | undefined;
  }) => ReactElement;
  /** Validation message. Its appearance is animated, its space is reserved. */
  error?: string;
  /** Persistent helper text shown below the control. */
  hint?: ReactNode;
  optional?: boolean;
  className?: string;
}

/**
 * Accessible wrapper that wires a label, hint and validation message to a
 * control. Errors animate in but occupy reserved space, so showing one never
 * shifts the rest of the form.
 */
export function Field({
  label,
  children,
  error,
  hint,
  optional,
  className,
}: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy =
    [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ") ||
    undefined;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id} optional={optional}>
        {label}
      </Label>
      {children({
        id,
        "aria-invalid": Boolean(error),
        "aria-describedby": describedBy,
      })}
      {hint ? (
        <p id={hintId} className="text-xs leading-relaxed text-neutral-500">
          {hint}
        </p>
      ) : null}
      <div className="min-h-4">
        <AnimatePresence initial={false}>
          {error ? (
            <motion.p
              key="error"
              id={errorId}
              role="alert"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={transitions.fast}
              className="flex items-center gap-1.5 text-xs font-medium text-danger"
            >
              <AlertCircle
                className="h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              {error}
            </motion.p>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}
