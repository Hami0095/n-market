import type { ReactNode } from "react";

/**
 * Shared shell for the policy pages, so terms, privacy and cookies read as one
 * document set rather than three pages that drifted apart.
 */
export function LegalPage({
  title,
  updated,
  intro,
  children,
}: {
  title: string;
  /** ISO date. Rendered as the "last updated" line a reader looks for first. */
  updated: string;
  intro: ReactNode;
  children: ReactNode;
}) {
  return (
    <main id="main" className="page">
      <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <header className="mb-8">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            {title}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Last updated{" "}
            <time dateTime={updated}>
              {new Date(updated).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </time>
          </p>
          <div className="mt-4 text-base leading-relaxed text-muted-foreground">
            {intro}
          </div>
        </header>
        <div className="legal-prose space-y-8">{children}</div>
      </div>
    </main>
  );
}

export function LegalSection({
  id,
  heading,
  children,
}: {
  id: string;
  heading: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="text-xl font-semibold tracking-tight">{heading}</h2>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-muted-foreground">
        {children}
      </div>
    </section>
  );
}

/**
 * Marks a detail that cannot be filled in from the codebase -- the registered
 * entity, its address, the governing jurisdiction. Rendered visibly rather
 * than left blank: a policy that silently omits who the data controller is
 * reads as complete when it is not, and these pages must not go live with
 * these unresolved.
 */
export function Pending({ children }: { children: ReactNode }) {
  return (
    <mark className="rounded bg-amber-100 px-1 py-0.5 font-medium text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
      [{children}]
    </mark>
  );
}
