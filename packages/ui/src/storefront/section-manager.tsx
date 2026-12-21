"use client";

import type {
  StorefrontSection,
  StorefrontSectionKind,
} from "@marketplace/types";
import { Button } from "../button";
import { Field } from "../field";
import { Input, Textarea } from "../input";
import { Switch } from "../switch";
import { cn } from "../lib/cn";
import { ArrowDown, ArrowUp, ChevronDown } from "lucide-react";
import { useState } from "react";

/**
 * Homepage section manager.
 *
 * Deliberately not a drag-and-drop page builder: sections are a fixed set,
 * each is switched on or off, moved with two buttons, and edited in place.
 * That is keyboard-operable, works on a phone, and needs no pointer gestures.
 */

const KIND_LABEL: Record<StorefrontSectionKind, string> = {
  HERO: "Hero banner",
  PROMO: "Promotion",
  FEATURED_PRODUCTS: "Featured products",
  FEATURED_COLLECTIONS: "Featured collections",
  CATEGORY_NAV: "Category links",
  NEW_ARRIVALS: "New arrivals",
  BEST_SELLERS: "Best sellers",
  BRAND_INTRO: "About your brand",
};

const KIND_HINT: Record<StorefrontSectionKind, string> = {
  HERO: "The first thing a visitor sees. An image, a line of text and a link.",
  PROMO: "A single message — a sale, free delivery, a launch date.",
  FEATURED_PRODUCTS: "Products you choose, shown first.",
  FEATURED_COLLECTIONS: "Groups of products you want to highlight.",
  CATEGORY_NAV: "Links to your categories, so people can narrow down.",
  NEW_ARRIVALS: "Your most recently added products.",
  BEST_SELLERS: "Needs sales history. Empty until you have orders.",
  BRAND_INTRO: "Who you are and what you make, in a short paragraph.",
};

/** Which content fields each kind actually uses. */
const USES = {
  heading: new Set<StorefrontSectionKind>([
    "HERO",
    "PROMO",
    "FEATURED_PRODUCTS",
    "FEATURED_COLLECTIONS",
    "CATEGORY_NAV",
    "NEW_ARRIVALS",
    "BEST_SELLERS",
    "BRAND_INTRO",
  ]),
  subheading: new Set<StorefrontSectionKind>(["HERO", "PROMO"]),
  body: new Set<StorefrontSectionKind>(["PROMO", "BRAND_INTRO"]),
  image: new Set<StorefrontSectionKind>(["HERO", "PROMO"]),
  cta: new Set<StorefrontSectionKind>(["HERO", "PROMO"]),
  limit: new Set<StorefrontSectionKind>([
    "FEATURED_PRODUCTS",
    "NEW_ARRIVALS",
    "BEST_SELLERS",
  ]),
};

export function SectionManager({
  sections,
  onChange,
}: {
  sections: StorefrontSection[];
  onChange: (next: StorefrontSection[]) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);

  function patch(id: string, next: Partial<StorefrontSection>) {
    onChange(
      sections.map((section) =>
        section.id === id ? { ...section, ...next } : section,
      ),
    );
  }

  function patchContent(
    id: string,
    next: Partial<StorefrontSection["content"]>,
  ) {
    onChange(
      sections.map((section) =>
        section.id === id
          ? { ...section, content: { ...section.content, ...next } }
          : section,
      ),
    );
  }

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= sections.length) return;
    const next = [...sections];
    const a = next[index];
    const b = next[target];
    if (!a || !b) return;
    next[index] = b;
    next[target] = a;
    onChange(next);
  }

  return (
    <ul className="divide-y divide-neutral-200 rounded-lg border border-neutral-200">
      {sections.map((section, index) => {
        const expanded = open === section.id;
        return (
          <li key={section.id}>
            <div className="flex items-center gap-3 px-3.5 py-3">
              <div className="flex flex-col">
                <button
                  type="button"
                  aria-label={`Move ${KIND_LABEL[section.kind]} up`}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                  className="rounded p-0.5 text-neutral-400 hover:text-ink disabled:opacity-30"
                >
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${KIND_LABEL[section.kind]} down`}
                  disabled={index === sections.length - 1}
                  onClick={() => move(index, 1)}
                  className="rounded p-0.5 text-neutral-400 hover:text-ink disabled:opacity-30"
                >
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setOpen(expanded ? null : section.id)}
                aria-expanded={expanded}
                className="min-w-0 flex-1 text-left"
              >
                <span className="flex items-center gap-1.5 text-sm font-medium">
                  {KIND_LABEL[section.kind]}
                  <ChevronDown
                    className={cn(
                      "h-3.5 w-3.5 text-neutral-400 transition-transform duration-150",
                      expanded && "rotate-180",
                    )}
                    aria-hidden="true"
                  />
                </span>
                <span className="mt-0.5 block truncate text-xs text-neutral-500">
                  {KIND_HINT[section.kind]}
                </span>
              </button>

              <Switch
                checked={section.enabled}
                onCheckedChange={(enabled) => patch(section.id, { enabled })}
                aria-label={`Show ${KIND_LABEL[section.kind]} on your homepage`}
              />
            </div>

            {expanded ? (
              <div className="grid gap-3.5 border-t border-neutral-100 bg-neutral-50/60 px-3.5 py-4">
                {USES.heading.has(section.kind) ? (
                  <Field label="Heading" optional>
                    {(props) => (
                      <Input
                        {...props}
                        value={section.content.heading ?? ""}
                        onChange={(event) =>
                          patchContent(section.id, {
                            heading: event.target.value,
                          })
                        }
                      />
                    )}
                  </Field>
                ) : null}

                {USES.subheading.has(section.kind) ? (
                  <Field label="Subheading" optional>
                    {(props) => (
                      <Input
                        {...props}
                        value={section.content.subheading ?? ""}
                        onChange={(event) =>
                          patchContent(section.id, {
                            subheading: event.target.value,
                          })
                        }
                      />
                    )}
                  </Field>
                ) : null}

                {USES.body.has(section.kind) ? (
                  <Field
                    label="Text"
                    optional
                    hint="Plain text only. Formatting and links are not rendered."
                  >
                    {(props) => (
                      <Textarea
                        {...props}
                        rows={3}
                        value={section.content.body ?? ""}
                        onChange={(event) =>
                          patchContent(section.id, { body: event.target.value })
                        }
                      />
                    )}
                  </Field>
                ) : null}

                {USES.image.has(section.kind) ? (
                  <Field
                    label="Image address"
                    optional
                    hint="Paste the address of an image you have uploaded. Uploading from here needs file storage, which is not connected yet."
                  >
                    {(props) => (
                      <Input
                        {...props}
                        placeholder="/uploads/your-image.jpg"
                        value={section.content.imageUrl ?? ""}
                        onChange={(event) =>
                          patchContent(section.id, {
                            imageUrl: event.target.value || null,
                          })
                        }
                      />
                    )}
                  </Field>
                ) : null}

                {USES.cta.has(section.kind) ? (
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <Field label="Button text" optional>
                      {(props) => (
                        <Input
                          {...props}
                          value={section.content.ctaLabel ?? ""}
                          onChange={(event) =>
                            patchContent(section.id, {
                              ctaLabel: event.target.value,
                            })
                          }
                        />
                      )}
                    </Field>
                    <Field
                      label="Button link"
                      optional
                      hint="A path on your store, starting with /"
                    >
                      {(props) => (
                        <Input
                          {...props}
                          placeholder="/"
                          value={section.content.ctaHref ?? ""}
                          onChange={(event) =>
                            patchContent(section.id, {
                              ctaHref: event.target.value,
                            })
                          }
                        />
                      )}
                    </Field>
                  </div>
                ) : null}

                {USES.limit.has(section.kind) ? (
                  <Field label="How many products to show" optional>
                    {(props) => (
                      <Input
                        {...props}
                        type="number"
                        min={1}
                        max={24}
                        className="max-w-28"
                        value={section.content.limit ?? 8}
                        onChange={(event) =>
                          patchContent(section.id, {
                            limit: Number(event.target.value) || 1,
                          })
                        }
                      />
                    )}
                  </Field>
                ) : null}

                <div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setOpen(null)}
                  >
                    Done
                  </Button>
                </div>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
