"use client";

import { Button, Input, Label, cn } from "@marketplace/ui";
import { AnimatePresence, motion } from "framer-motion";
import { Plus, Trash2 } from "lucide-react";
import { useId } from "react";

export type DraftVariant = {
  id: string;
  name: string;
  sku: string;
  stockOnHand: number;
};

/**
 * Variant editor.
 *
 * A product either has variants with their own stock, or a single stock
 * figure — never both. Adding the first variant hands stock tracking over to
 * the variant rows.
 */
export function VariantEditor({
  variants,
  onChange,
}: {
  variants: DraftVariant[];
  onChange: (next: DraftVariant[]) => void;
}) {
  const id = useId();

  function add() {
    onChange([
      ...variants,
      {
        id: `${id}-${variants.length}-${Date.now()}`,
        name: "",
        sku: "",
        stockOnHand: 0,
      },
    ]);
  }

  function patch(index: number, partial: Partial<DraftVariant>) {
    onChange(
      variants.map((variant, candidate) =>
        candidate === index ? { ...variant, ...partial } : variant,
      ),
    );
  }

  const total = variants.reduce((sum, variant) => sum + variant.stockOnHand, 0);

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <Label>Variants</Label>
          <p className="mt-0.5 text-xs leading-relaxed text-neutral-500">
            Sizes, colours or anything else a customer picks before ordering.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={add}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add variant
        </Button>
      </div>

      <AnimatePresence initial={false}>
        {variants.length > 0 ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
            className="overflow-hidden"
          >
            <ul className="mt-4 space-y-2.5">
              <AnimatePresence initial={false}>
                {variants.map((variant, index) => (
                  <motion.li
                    key={variant.id}
                    layout
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="grid grid-cols-[1fr_1fr_6rem_auto] items-end gap-2.5"
                  >
                    <div>
                      {index === 0 ? (
                        <Label className="mb-1.5 block text-xs text-neutral-500">
                          Name
                        </Label>
                      ) : null}
                      <Input
                        inputSize="sm"
                        value={variant.name}
                        onChange={(event) =>
                          patch(index, { name: event.target.value })
                        }
                        placeholder="Medium"
                        aria-label={`Variant ${index + 1} name`}
                      />
                    </div>
                    <div>
                      {index === 0 ? (
                        <Label className="mb-1.5 block text-xs text-neutral-500">
                          SKU
                        </Label>
                      ) : null}
                      <Input
                        inputSize="sm"
                        value={variant.sku}
                        onChange={(event) =>
                          patch(index, { sku: event.target.value })
                        }
                        placeholder="KURTA-M"
                        aria-label={`Variant ${index + 1} SKU`}
                      />
                    </div>
                    <div>
                      {index === 0 ? (
                        <Label className="mb-1.5 block text-xs text-neutral-500">
                          Stock
                        </Label>
                      ) : null}
                      <Input
                        inputSize="sm"
                        type="number"
                        min={0}
                        step={1}
                        inputMode="numeric"
                        value={variant.stockOnHand}
                        onChange={(event) =>
                          patch(index, {
                            stockOnHand: Math.max(
                              0,
                              Number(event.target.value) || 0,
                            ),
                          })
                        }
                        aria-label={`Variant ${index + 1} stock`}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove variant ${index + 1}`}
                      onClick={() =>
                        onChange(variants.filter((_, i) => i !== index))
                      }
                      className={cn("text-neutral-400 hover:text-danger")}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>

            <p className="mt-3 text-xs text-neutral-500 tabular-nums">
              Total stock across variants: {total}
            </p>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
