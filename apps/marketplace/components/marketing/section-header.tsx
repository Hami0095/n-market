import { Button, cn } from "@marketplace/ui";
import { ArrowRight } from "lucide-react";
import Link from "next/link";

/** Heading row for a discovery section, with an optional "see all" link. */
export function SectionHeader({
  overline,
  title,
  description,
  href,
  linkLabel = "See all",
  className,
}: {
  overline?: string;
  title: string;
  description?: string;
  href?: string;
  linkLabel?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-end justify-between gap-x-6 gap-y-3",
        className,
      )}
    >
      <div className="max-w-2xl">
        {overline ? (
          <p className="text-overline font-medium uppercase tracking-[0.14em] text-neutral-400">
            {overline}
          </p>
        ) : null}
        <h2 className="mt-2 text-headline font-medium tracking-tight text-balance">
          {title}
        </h2>
        {description ? (
          <p className="mt-2.5 text-sm leading-relaxed text-neutral-500 text-pretty sm:text-base">
            {description}
          </p>
        ) : null}
      </div>

      {href ? (
        <Button asChild variant="ghost" size="sm" className="shrink-0">
          <Link href={href}>
            {linkLabel}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </Button>
      ) : null}
    </div>
  );
}
