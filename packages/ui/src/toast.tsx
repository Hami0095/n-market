"use client";

import { AlertCircle, CheckCircle2, Info, TriangleAlert } from "lucide-react";
import { Toaster as SonnerToaster, toast } from "sonner";

/**
 * Toast host. Mount once per app, inside the root layout.
 *
 * Toasts enter from the right edge on desktop and from the bottom on mobile,
 * where a right-edge toast would cover the bottom navigation.
 */
export function Toaster() {
  return (
    <SonnerToaster
      position="bottom-right"
      offset={16}
      gap={10}
      duration={4500}
      closeButton
      icons={{
        success: <CheckCircle2 className="h-4 w-4 text-success" />,
        error: <AlertCircle className="h-4 w-4 text-danger" />,
        warning: <TriangleAlert className="h-4 w-4 text-warning" />,
        info: <Info className="h-4 w-4 text-info" />,
      }}
      toastOptions={{
        classNames: {
          toast:
            "!bg-surface !border !border-neutral-200 !rounded-md !shadow-overlay !text-ink !font-sans",
          title: "!text-sm !font-medium",
          description: "!text-xs !text-neutral-500 !leading-relaxed",
          actionButton: "!bg-ink !text-canvas !rounded-sm !text-xs",
          cancelButton:
            "!bg-neutral-100 !text-neutral-600 !rounded-sm !text-xs",
          closeButton: "!bg-surface !border-neutral-200 !text-neutral-500",
        },
      }}
    />
  );
}

export { toast };
