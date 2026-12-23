"use client";

import type { ProductImage } from "@marketplace/types";
import { Button, cn, toast } from "@marketplace/ui";
import { AnimatePresence, motion } from "framer-motion";
import { ImagePlus, Trash2, UploadCloud } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import { uploadProductImage } from "../../lib/supabase";

type ManagedImage = {
  id: string;
  url: string;
  /** 0–99 while uploading, null once confirmed stored. */
  progress: number | null;
  failed?: boolean;
};

export function ProductImageUploader({
  initialImages,
  onImagesChange,
}: {
  initialImages: ProductImage[];
  onImagesChange?: (urls: string[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [images, setImages] = useState<ManagedImage[]>(
    initialImages.map((image) => ({
      id: image.id,
      url: image.url,
      progress: null,
    })),
  );

  // Notify parent whenever the confirmed image list changes (after each upload/remove).
  useEffect(() => {
    onImagesChange?.(
      images
        .filter((img) => !img.failed && img.progress === null)
        .map((img) => img.url),
    );
    // onImagesChange identity is stable (defined inline in parent) — intentionally omitted
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [images]);

  const addFiles = useCallback(
    async (files: FileList | null) => {
      if (!files) return;
      const accepted = Array.from(files)
        .filter((f) => f.type.startsWith("image/"))
        .slice(0, 8);

      const placeholders: ManagedImage[] = accepted.map((file) => ({
        id: `pending_${crypto.randomUUID()}`,
        url: URL.createObjectURL(file),
        progress: 0,
      }));

      setImages((current) => {
        const next = [...current, ...placeholders];
        return next;
      });

      await Promise.all(
        accepted.map(async (file, i) => {
          const placeholder = placeholders[i]!;
          try {
            const publicUrl = await uploadProductImage(file, (pct) => {
              setImages((current) =>
                current.map((img) =>
                  img.id === placeholder.id ? { ...img, progress: pct } : img,
                ),
              );
            });

            // Revoke the blob URL and replace with the real Supabase URL
            URL.revokeObjectURL(placeholder.url);

            setImages((current) =>
              current.map((img) =>
                img.id === placeholder.id
                  ? { id: publicUrl, url: publicUrl, progress: null }
                  : img,
              ),
            );
          } catch (err) {
            toast.error("Image upload failed", {
              description:
                err instanceof Error ? err.message : "Please try again.",
            });
            setImages((current) => {
              const next = current.map((img) =>
                img.id === placeholder.id
                  ? { ...img, progress: null, failed: true }
                  : img,
              );
              return next;
            });
          }
        }),
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  function remove(id: string) {
    setImages((current) => {
      const target = current.find((img) => img.id === id);
      if (target?.url.startsWith("blob:")) URL.revokeObjectURL(target.url);
      return current.filter((img) => img.id !== id);
    });
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    void addFiles(event.dataTransfer.files);
  }

  const uploading = images.some((img) => img.progress !== null && !img.failed);

  return (
    <div>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={cn(
          "rounded-lg border-2 border-dashed p-8 text-center transition-[border-color,background-color] duration-200",
          dragging
            ? "border-lime bg-lime/15"
            : "border-neutral-300 bg-neutral-50/60",
        )}
      >
        <motion.span
          animate={{ y: dragging ? -4 : 0, scale: dragging ? 1.06 : 1 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto grid h-11 w-11 place-items-center rounded-lg bg-surface text-neutral-500 shadow-subtle"
        >
          <UploadCloud className="h-5 w-5" aria-hidden="true" />
        </motion.span>
        <p className="mt-4 text-sm font-medium">
          {dragging ? "Drop to add" : "Drag images here"}
        </p>
        <p className="mt-1 text-xs text-neutral-500">
          JPG, PNG or WebP. Up to 8 images.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-4"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
        >
          <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
          Choose files
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="sr-only"
          onChange={(event) => void addFiles(event.target.files)}
        />
      </div>

      <AnimatePresence initial={false}>
        {images.length > 0 ? (
          <motion.ul
            layout
            className="mt-5 grid grid-cols-3 gap-3 sm:grid-cols-4"
          >
            <AnimatePresence initial={false}>
              {images.map((image, index) => (
                <motion.li
                  key={image.id}
                  layout
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className={cn(
                    "group relative aspect-square overflow-hidden rounded-md bg-neutral-100",
                    image.failed && "ring-2 ring-danger",
                  )}
                >
                  <Image
                    src={image.url}
                    alt=""
                    fill
                    sizes="160px"
                    unoptimized={image.url.startsWith("blob:")}
                    className="object-cover"
                  />
                  {index === 0 && !image.failed ? (
                    <span className="absolute left-1.5 top-1.5 rounded-sm bg-ink px-1.5 py-0.5 text-[0.625rem] font-medium text-canvas">
                      Main
                    </span>
                  ) : null}
                  {image.failed ? (
                    <span className="absolute left-1.5 top-1.5 rounded-sm bg-danger px-1.5 py-0.5 text-[0.625rem] font-medium text-canvas">
                      Failed
                    </span>
                  ) : null}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Remove image"
                    onClick={() => remove(image.id)}
                    className="absolute right-1.5 top-1.5 bg-surface/90 text-neutral-600 opacity-0 backdrop-blur-sm transition-opacity duration-150 hover:text-danger group-hover:opacity-100 focus-visible:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  {image.progress !== null && !image.failed ? (
                    <div className="absolute inset-x-0 bottom-0 h-1 bg-ink/15">
                      <motion.div
                        className="h-full bg-lime"
                        initial={{ width: 0 }}
                        animate={{ width: `${image.progress}%` }}
                        transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
                      />
                    </div>
                  ) : null}
                </motion.li>
              ))}
            </AnimatePresence>
          </motion.ul>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
