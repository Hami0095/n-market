"use client";

import { useState, useId } from "react";
import helpData from "./help-data";

export function HelpCentre() {
  const [query, setQuery] = useState("");
  const inputId = useId();

  const q = query.trim().toLowerCase();
  const results: Array<{ section: string; question: string; answer: string }> =
    [];

  for (const [section, items] of Object.entries(helpData)) {
    for (const [question, answer] of items) {
      if (
        !q ||
        question.toLowerCase().includes(q) ||
        answer.toLowerCase().includes(q) ||
        section.toLowerCase().includes(q)
      ) {
        results.push({ section, question, answer });
      }
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      {/* Header */}
      <header className="mb-10">
        <p className="identity-eyebrow">TRINKLIN</p>
        <h1 className="mt-2 text-title font-medium tracking-tight">
          Help centre
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-neutral-500">
          Answers to common questions about orders, payments and selling.
        </p>
      </header>

      {/* Search */}
      <div className="mb-8">
        <label htmlFor={inputId} className="sr-only">
          Search help articles
        </label>
        <input
          id={inputId}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search — try refund or payment"
          className="w-full rounded-lg border border-neutral-300 bg-surface px-4 py-3 text-sm text-ink transition-[border-color,box-shadow] focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10"
          aria-controls="help-results"
        />
      </div>

      {/* Results */}
      <div id="help-results" aria-live="polite" aria-atomic="false">
        {results.length === 0 ? (
          <p className="rounded-lg border border-neutral-200 px-5 py-8 text-center text-sm text-neutral-500">
            No results for &ldquo;{query}&rdquo;. Try a different word, or{" "}
            <a
              href="mailto:support@trinklin.com?subject=Help%20question"
              className="font-medium text-ink underline decoration-neutral-300 underline-offset-2 hover:decoration-ink"
            >
              email support
            </a>
            .
          </p>
        ) : (
          <HelpAccordion items={results} />
        )}
      </div>

      {/* Contact */}
      <div className="mt-14 rounded-xl border border-neutral-200 bg-surface px-6 py-8">
        <h2 className="text-base font-medium">Still need help?</h2>
        <p className="mt-2 text-sm leading-relaxed text-neutral-500">
          Our support team reads every message.
        </p>
        <div className="mt-5 flex flex-wrap gap-3 text-sm">
          <a
            href="mailto:support@trinklin.com?subject=Order%20support"
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-canvas px-4 py-2.5 font-medium text-ink transition-colors hover:border-neutral-300 hover:bg-neutral-50"
          >
            Orders &amp; payments
            <span aria-hidden="true">&rarr;</span>
            <span className="font-normal text-neutral-500">
              support@trinklin.com
            </span>
          </a>
          <a
            href="mailto:info@trinklin.com?subject=General%20inquiry"
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-canvas px-4 py-2.5 font-medium text-ink transition-colors hover:border-neutral-300 hover:bg-neutral-50"
          >
            General inquiries
            <span aria-hidden="true">&rarr;</span>
            <span className="font-normal text-neutral-500">
              info@trinklin.com
            </span>
          </a>
        </div>
      </div>
    </div>
  );
}

function HelpAccordion({
  items,
}: {
  items: Array<{ section: string; question: string; answer: string }>;
}) {
  const [open, setOpen] = useState<string | null>(null);

  const grouped = items.reduce<
    Record<string, Array<{ question: string; answer: string }>>
  >((acc, { section, question, answer }) => {
    (acc[section] ??= []).push({ question, answer });
    return acc;
  }, {});

  return (
    <div className="space-y-10">
      {Object.entries(grouped).map(([section, qs]) => (
        <section key={section} aria-label={section}>
          <h2 className="mb-4 text-xs font-semibold uppercase tracking-widest text-neutral-400">
            {section}
          </h2>
          <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200">
            {qs.map(({ question, answer }) => {
              const id = `${section}:${question}`;
              const expanded = open === id;
              return (
                <li key={question}>
                  <button
                    type="button"
                    id={`btn-${id}`}
                    aria-expanded={expanded}
                    aria-controls={`panel-${id}`}
                    onClick={() => setOpen(expanded ? null : id)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-ink transition-colors hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink/30 first:rounded-t-xl last:rounded-b-xl"
                  >
                    <span>{question}</span>
                    <span
                      aria-hidden="true"
                      className={`shrink-0 text-neutral-400 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}
                    >
                      ▾
                    </span>
                  </button>
                  <div
                    id={`panel-${id}`}
                    role="region"
                    aria-labelledby={`btn-${id}`}
                    hidden={!expanded}
                    className="px-5 pb-5 pt-1 text-sm leading-relaxed text-neutral-600"
                  >
                    {answer}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
