"use client";

import { useState, type ReactNode } from "react";
import { Button } from "./button";
import { Dialog, DialogContent, DialogPresence, DialogTrigger } from "./dialog";

/**
 * A confirmation before something consequential.
 *
 * `Dialog` has to be controlled for two reasons that are easy to get wrong
 * separately: `DialogContent` is animated, so it needs `DialogPresence` or its
 * exit never runs; and a dialog that confirms an action has to close when the
 * action succeeds, which an uncontrolled dialog cannot do. Both are handled
 * here once, so no call site has to remember either.
 *
 * `onConfirm` returns a promise. The dialog closes when it resolves and stays
 * open when it rejects, so a failed action leaves the user where they were,
 * with the error, rather than dropping them back having apparently succeeded.
 */
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  pendingLabel,
  variant = "primary",
  disabled = false,
  pending = false,
  onConfirm,
  children,
}: {
  trigger: ReactNode;
  title: string;
  /** Say what will actually happen, in plain words. */
  description: string;
  confirmLabel: string;
  pendingLabel?: string;
  variant?: "primary" | "danger";
  disabled?: boolean;
  pending?: boolean;
  onConfirm: () => void | Promise<unknown>;
  /** Anything the person needs to choose before confirming. */
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  async function confirm() {
    try {
      await onConfirm();
      setOpen(false);
    } catch {
      // Stay open: the caller surfaces the failure.
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogPresence open={open}>
        <DialogContent title={title} description={description}>
          {children}
          <div className="mt-5 flex justify-end">
            <Button
              size="sm"
              variant={variant === "danger" ? "danger" : "primary"}
              disabled={disabled}
              loading={pending}
              loadingLabel={pendingLabel ?? confirmLabel}
              onClick={() => void confirm()}
            >
              {confirmLabel}
            </Button>
          </div>
        </DialogContent>
      </DialogPresence>
    </Dialog>
  );
}
