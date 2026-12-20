"use client";

import type { StoreAppearance, StoreThemePreset } from "@marketplace/types";
import {
  Input,
  Label,
  RadioCard,
  RadioGroup,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  cn,
} from "@marketplace/ui";
import { motion } from "framer-motion";
import {
  FONT_PRESETS,
  LAYOUT_PRESETS,
  THEME_PRESETS,
} from "../../lib/storefront/theme";

/**
 * Appearance controls.
 *
 * Every change is pushed straight up to the parent, which re-renders the live
 * preview beside it — the seller sees the result as they adjust, without
 * saving or reloading.
 */
export function AppearanceEditor({
  value,
  onChange,
}: {
  value: StoreAppearance;
  onChange: (next: StoreAppearance) => void;
}) {
  function patch(partial: Partial<StoreAppearance>) {
    onChange({ ...value, ...partial });
  }

  return (
    <div className="space-y-7">
      {/* Theme ---------------------------------------------------- */}
      <fieldset>
        <legend className="text-sm font-medium">Theme</legend>
        <p className="mt-1 text-xs leading-relaxed text-neutral-500">
          Each theme is a complete look, not just a colour change.
        </p>
        <RadioGroup
          value={value.theme}
          onValueChange={(next) => patch({ theme: next as StoreThemePreset })}
          className="mt-3 gap-2.5 sm:grid-cols-2"
          aria-label="Storefront theme"
        >
          {THEME_PRESETS.map((preset) => (
            <RadioCard
              key={preset.value}
              value={preset.value}
              label={preset.label}
              description={preset.description}
              icon={
                <span className="flex gap-0.5" aria-hidden="true">
                  {preset.swatches.map((swatch, index) => (
                    <span
                      key={index}
                      className="h-3 w-3 rounded-full border border-neutral-200"
                      style={{ background: swatch }}
                    />
                  ))}
                </span>
              }
            />
          ))}
        </RadioGroup>
      </fieldset>

      <Separator />

      {/* Brand colours -------------------------------------------- */}
      <fieldset>
        <legend className="text-sm font-medium">Brand colours</legend>
        <p className="mt-1 text-xs leading-relaxed text-neutral-500">
          Used for your buttons and highlights. We pick readable text for
          whichever colour you choose.
        </p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <ColorField
            label="Primary"
            value={value.primaryColor}
            onChange={(next) => patch({ primaryColor: next })}
          />
          <ColorField
            label="Secondary"
            value={value.secondaryColor}
            onChange={(next) => patch({ secondaryColor: next })}
          />
        </div>
      </fieldset>

      <Separator />

      {/* Typography ----------------------------------------------- */}
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="store-font">Typeface</Label>
          <Select
            value={value.font}
            onValueChange={(next) =>
              patch({ font: next as StoreAppearance["font"] })
            }
          >
            <SelectTrigger id="store-font" className="mt-1.5">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FONT_PRESETS.map((preset) => (
                <SelectItem key={preset.value} value={preset.value}>
                  <span style={{ fontFamily: preset.stack }}>
                    {preset.label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label htmlFor="store-columns">Products per row</Label>
          <Select
            value={String(value.productGridColumns)}
            onValueChange={(next) =>
              patch({
                productGridColumns: Number(next) as 2 | 3 | 4,
              })
            }
          >
            <SelectTrigger id="store-columns" className="mt-1.5">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[2, 3, 4].map((count) => (
                <SelectItem key={count} value={String(count)}>
                  {count} columns
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="mt-1.5 text-xs text-neutral-500">
            On phones the grid always falls back to two columns.
          </p>
        </div>
      </div>

      <Separator />

      {/* Layout ---------------------------------------------------- */}
      <fieldset>
        <legend className="text-sm font-medium">Layout</legend>
        <RadioGroup
          value={value.layout}
          onValueChange={(next) =>
            patch({ layout: next as StoreAppearance["layout"] })
          }
          className="mt-3 gap-2.5"
          aria-label="Storefront layout"
        >
          {LAYOUT_PRESETS.map((preset) => (
            <RadioCard
              key={preset.value}
              value={preset.value}
              label={preset.label}
              description={preset.description}
            />
          ))}
        </RadioGroup>
      </fieldset>
    </div>
  );
}

/**
 * Hex colour input with a native swatch picker.
 *
 * The swatch is the browser's own colour input, so it works on touch devices;
 * the text field accepts a pasted hex, which is how brand colours usually
 * arrive.
 */
function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const valid = /^#[0-9a-fA-F]{6}$/.test(value);

  return (
    <div>
      <Label htmlFor={`color-${label}`}>{label}</Label>
      <div className="mt-1.5 flex items-center gap-2.5">
        <motion.label
          className={cn(
            "relative h-11 w-11 shrink-0 cursor-pointer overflow-hidden rounded-md border border-neutral-300",
            "motion-safe:transition-colors motion-safe:duration-300",
          )}
          style={{ background: valid ? value : "#FFFFFF" }}
          whileTap={{ scale: 0.95 }}
        >
          <span className="sr-only">Pick {label.toLowerCase()} colour</span>
          <input
            type="color"
            value={valid ? value : "#000000"}
            onChange={(event) => onChange(event.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </motion.label>
        <Input
          id={`color-${label}`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={!valid}
          placeholder="#C8F169"
          className="font-mono uppercase"
          maxLength={7}
        />
      </div>
      {!valid ? (
        <p className="mt-1.5 text-xs text-danger">
          Use a six-digit hex colour, like #C8F169.
        </p>
      ) : null}
    </div>
  );
}
