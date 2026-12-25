"use client";

import type {
  StorefrontConfig,
  StorefrontFontPreset,
  StorefrontThemeConfig,
  StorefrontThemePreset,
} from "@marketplace/types";
import { PRESET_DEFAULTS } from "@marketplace/validation/storefront-defaults";
import { Check, Monitor, Smartphone } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Field } from "../field";
import { Input } from "../input";
import { cn } from "../lib/cn";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../select";
import { Separator } from "../separator";
import { Tabs, TabsList, TabsTrigger } from "../tabs";
import { SectionManager } from "./section-manager";
import { StorefrontPreview } from "./storefront-preview";
import type { SectionData } from "./storefront-sections";
import { FONT_PRESET_LABELS, THEME_PRESET_OPTIONS } from "./theme-engine";

/**
 * Storefront designer.
 *
 * The editing surface itself: theme, brand and homepage, beside a live preview
 * of the real storefront components. It is shared by the seller portal and by
 * an administrator working with a seller's permission, so both see and change
 * exactly the same thing — there is no second, divergent editor.
 *
 * It holds no save logic on purpose. Who may save, what endpoint it goes to,
 * and whether publishing is even allowed all differ between the two callers,
 * so each supplies its own actions through `actions`.
 */

const FONT_OPTIONS: StorefrontFontPreset[] = [
  "DEFAULT",
  "GROTESK",
  "EDITORIAL_SERIF",
  "TECH_MONO",
];

const HEADER_OPTIONS = [
  { value: "STANDARD", label: "Logo left, links right" },
  { value: "CENTERED", label: "Centred, stacked" },
  { value: "MINIMAL", label: "Single slim line" },
] as const;

const CARD_OPTIONS = [
  { value: "QUIET", label: "Image, then text" },
  { value: "FRAMED", label: "Bordered card" },
  { value: "OVERLAY", label: "Text over image" },
] as const;

const BUTTON_OPTIONS = [
  { value: "SOLID", label: "Solid" },
  { value: "OUTLINE", label: "Outline" },
  { value: "PILL", label: "Pill" },
] as const;

const GRID_OPTIONS = [
  { value: "SPACIOUS", label: "Spacious" },
  { value: "BALANCED", label: "Balanced" },
  { value: "DENSE", label: "Dense" },
] as const;

const COLOR_FIELDS = [
  {
    key: "primary",
    label: "Primary",
    hint: "Text, headings and solid buttons",
  },
  { key: "secondary", label: "Secondary", hint: "Panels and quiet surfaces" },
  { key: "accent", label: "Accent", hint: "Highlights and prices" },
  { key: "background", label: "Background", hint: "The page itself" },
] as const;

export function StorefrontDesigner({
  config,
  onChange,
  data,
  actions,
}: {
  config: StorefrontConfig;
  onChange: (next: StorefrontConfig) => void;
  data: SectionData;
  /** Save, publish, discard — whatever this caller is actually allowed to do. */
  actions?: ReactNode;
}) {
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [tab, setTab] = useState("theme");

  function setTheme(next: Partial<StorefrontThemeConfig>) {
    onChange({ ...config, theme: { ...config.theme, ...next } });
  }

  /**
   * Choosing a preset applies that preset's layout and colours.
   *
   * Typography is excluded on purpose: a font choice survives every theme
   * change, so type stays consistent across the marketplace.
   */
  function choosePreset(preset: StorefrontThemePreset) {
    onChange({
      ...config,
      theme: {
        ...config.theme,
        preset,
        ...PRESET_DEFAULTS[preset],
        font: config.theme.font,
      },
    });
  }

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
      <div className="min-w-0">
        {actions}

        <Tabs value={tab} onValueChange={setTab} className="mt-5">
          <TabsList>
            <TabsTrigger value="theme">Theme</TabsTrigger>
            <TabsTrigger value="brand">Brand</TabsTrigger>
            <TabsTrigger value="homepage">Homepage</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="mt-4">
          {tab === "theme" ? (
            <div className="grid gap-2.5">
              {THEME_PRESET_OPTIONS.map((option) => {
                const selected = config.theme.preset === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => choosePreset(option.value)}
                    aria-pressed={selected}
                    className={cn(
                      "flex items-start gap-3 rounded-lg border px-3.5 py-3 text-left transition-colors duration-150",
                      selected
                        ? "border-ink bg-lilac/55 shadow-[2px_3px_0_#251337]"
                        : "border-neutral-300 hover:border-ink",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="mt-0.5 flex shrink-0 gap-0.5"
                    >
                      {(["primary", "accent", "secondary"] as const).map(
                        (key) => (
                          <span
                            key={key}
                            className="h-7 w-3 rounded-full ring-1 ring-ink/10"
                            style={{
                              background:
                                PRESET_DEFAULTS[option.value].colors[key],
                            }}
                          />
                        ),
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-sm font-bold">
                        {option.label}
                        {selected ? (
                          <Check
                            className="h-3.5 w-3.5"
                            strokeWidth={3}
                            aria-hidden="true"
                          />
                        ) : null}
                      </span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-neutral-500">
                        {option.suitedTo}
                      </span>
                    </span>
                  </button>
                );
              })}
              <p className="text-xs leading-relaxed text-neutral-500">
                Changing theme rearranges the storefront and resets its colours.
                It never touches products, prices or stock, and it never changes
                typography.
              </p>
            </div>
          ) : null}

          {tab === "brand" ? (
            <div className="grid gap-4">
              <div className="grid gap-3 min-[400px]:grid-cols-2">
                {COLOR_FIELDS.map((field) => (
                  <Field key={field.key} label={field.label} hint={field.hint}>
                    {(props) => (
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label={`${field.label} colour`}
                          value={config.theme.colors[field.key]}
                          onChange={(event) =>
                            setTheme({
                              colors: {
                                ...config.theme.colors,
                                [field.key]: event.target.value.toUpperCase(),
                              },
                            })
                          }
                          className="h-9 w-9 shrink-0 cursor-pointer rounded-md border border-neutral-200 bg-transparent p-0.5"
                        />
                        <Input
                          {...props}
                          value={config.theme.colors[field.key]}
                          onChange={(event) =>
                            setTheme({
                              colors: {
                                ...config.theme.colors,
                                [field.key]: event.target.value,
                              },
                            })
                          }
                          className="min-w-0 px-2 font-mono text-xs uppercase"
                        />
                      </div>
                    )}
                  </Field>
                ))}
              </div>

              <Field
                label="Typography"
                hint="The default matches the rest of Trinklin and is recommended. It is kept when the theme changes."
              >
                {() => (
                  <Select
                    value={config.theme.font}
                    onValueChange={(value) =>
                      setTheme({ font: value as StorefrontFontPreset })
                    }
                  >
                    <SelectTrigger className="max-w-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FONT_OPTIONS.map((font) => (
                        <SelectItem key={font} value={font}>
                          {FONT_PRESET_LABELS[font]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </Field>

              <Separator />

              <ChoiceRow
                label="Header"
                value={config.theme.header}
                options={HEADER_OPTIONS}
                onChange={(header) => setTheme({ header })}
              />
              <ChoiceRow
                label="Product cards"
                value={config.theme.productCard}
                options={CARD_OPTIONS}
                onChange={(productCard) => setTheme({ productCard })}
              />
              <ChoiceRow
                label="Buttons"
                value={config.theme.button}
                options={BUTTON_OPTIONS}
                onChange={(button) => setTheme({ button })}
              />
              <ChoiceRow
                label="Grid spacing"
                value={config.theme.grid}
                options={GRID_OPTIONS}
                onChange={(grid) => setTheme({ grid })}
              />
              <ChoiceRow
                label="Products per row"
                value={String(config.theme.productGridColumns)}
                options={[
                  { value: "2", label: "2" },
                  { value: "3", label: "3" },
                  { value: "4", label: "4" },
                ]}
                onChange={(value) =>
                  setTheme({ productGridColumns: Number(value) as 2 | 3 | 4 })
                }
              />
            </div>
          ) : null}

          {tab === "homepage" ? (
            <SectionManager
              sections={config.homepage.sections}
              onChange={(sections) =>
                onChange({ ...config, homepage: { sections } })
              }
            />
          ) : null}
        </div>
      </div>

      <div className="min-w-0 lg:sticky lg:top-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-xl tracking-tight font-bold">Preview</h2>
          <div
            className="inline-flex rounded-full bg-neutral-100 p-1"
            role="group"
            aria-label="Preview size"
          >
            {(
              [
                { value: "desktop", label: "Desktop", icon: Monitor },
                { value: "mobile", label: "Mobile", icon: Smartphone },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={viewport === option.value}
                onClick={() => setViewport(option.value)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold transition-colors duration-150",
                  viewport === option.value
                    ? "bg-ink text-canvas"
                    : "text-neutral-500 hover:text-ink",
                )}
              >
                <option.icon className="h-3.5 w-3.5" aria-hidden="true" />
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <StorefrontPreview
          theme={config.theme}
          homepage={config.homepage}
          data={data}
          viewport={viewport}
        />
      </div>
    </div>
  );
}

function ChoiceRow<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <div>
      <span className="text-xs font-bold text-neutral-600">{label}</span>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            className={cn(
              "rounded-full border px-3 py-2 text-xs transition-colors duration-150",
              value === option.value
                ? "border-ink bg-ink text-canvas"
                : "border-neutral-200 text-neutral-600 hover:border-neutral-300",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
