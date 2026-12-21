"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { AccessGrants } from "../../../components/access/access-grants";

/**
 * Who can act on your behalf.
 *
 * Separate from Settings' other sections because it is about authority rather
 * than configuration: this is where a seller sees exactly what they have
 * allowed, and takes it back.
 */
export default function AccessPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-8 sm:px-8 sm:py-10">
      <Link
        href="/settings"
        className="inline-flex items-center gap-1.5 text-xs text-neutral-500 underline-offset-4 hover:text-ink hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Settings
      </Link>
      <h1 className="mt-3 text-title font-medium tracking-tight">
        Account access
      </h1>
      <p className="mt-1.5 max-w-prose text-sm leading-relaxed text-neutral-500">
        You stay the owner of your account and your store. If our team is
        helping you set up, they can only do what you allow here, only for as
        long as you allow it, and only you can publish your storefront.
      </p>

      <div className="mt-8">
        <AccessGrants />
      </div>
    </div>
  );
}
