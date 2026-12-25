"use client";

import { Button } from "@marketplace/ui";
import Link from "next/link";
import { useEffect, useState } from "react";

const DISMISSED_KEY = "trinklin.cookie-notice.dismissed";

/**
 * Tells people which cookies we set. Deliberately a notice, not a consent gate.
 *
 * Consent is required for cookies that are not strictly necessary. Trinklin
 * sets two, both needed to keep someone signed in, and runs no analytics or
 * advertising. There is therefore nothing to withhold consent from, and an
 * Accept/Reject choice would be theatre: "Reject" could only either break
 * signing in or do nothing at all, and a button that does nothing is worse
 * than no button.
 *
 * If a non-essential cookie is ever added, this is the component to replace
 * with a real consent manager, and the new cookie must stay off until then.
 */
export function CookieNotice() {
  // Starts hidden and appears after mount. Rendering it during the server pass
  // would flash the notice to someone who dismissed it months ago.
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(DISMISSED_KEY) !== "1") setVisible(true);
    } catch {
      // Storage can be unavailable in private modes. Showing the notice is the
      // safe failure: it informs, and the worst case is seeing it twice.
      setVisible(true);
    }
  }, []);

  function dismiss() {
    setVisible(false);
    try {
      window.localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // Nothing to do; the notice simply returns next visit.
    }
  }

  if (!visible) return null;

  return (
    <div
      // Not a dialog: it takes no decision and must not trap focus or block
      // the page. A polite region lets a screen reader finish the page first.
      role="region"
      aria-label="Cookie notice"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-neutral-200 bg-surface/95 p-4 backdrop-blur sm:p-5"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm leading-relaxed text-neutral-600">
          We use two cookies, only to keep you signed in. No analytics, no
          advertising, no third-party tracking.{" "}
          <Link href="/cookies" className="underline underline-offset-2">
            Read the cookie policy
          </Link>
          .
        </p>
        <Button
          type="button"
          variant="outline"
          onClick={dismiss}
          className="shrink-0 self-start sm:self-auto"
        >
          Got it
        </Button>
      </div>
    </div>
  );
}
