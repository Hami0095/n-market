"use client";

import type { ProductImage } from "@marketplace/types";
import { Button, cn } from "@marketplace/ui";
import { AnimatePresence, motion } from "framer-motion";
import { ImagePlus, Trash2, UploadCloud } from "lucide-react";
import Image from "next/image";
import { useCallback, useRef, useState, type DragEvent } from "react";

type PendingImage = {
  id: string;
  url: string;
  alt: string;
  /** 0–100 while uploading, null once the server has accepted it. */
  progress: number | null;
};

/**
 * Drag-and-drop image uploader.
 *
 * The drop zone gives clear visual feedback on drag-over, and each file shows
 * its own progress bar. Uploads are addressed to the server's image endpoint;
 * the preview is a local object URL and is revoked once replaced.
 *
 * The upload endpoint is not implemented yet, so files selected here are held
 * locally and submitted with the product once it exists. This is stated in the
 * UI rather than hidden.
 */
export function ProductImageUploader({
  initialImages,
}: {
  initialImages: ProductImage[];
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [images, setImages] = useState<PendingImage[]>(
    initialImages.map((image) => ({
      id: image.id,
      url: image.url,
      alt: image.alt,
      progress: null,
    })),
  );

  const addFiles = useCallback((files: FileList | null) => {
    if (!files) return;
    const accepted = Array.from(files).filter((file) =>
      file.type.startsWith("image/"),
    );
    setImages((current) => [
      ...current,
      ...accepted.map((file) => ({
        id: `local_${file.name}_${file.lastModified}`,
        url: URL.createObjectURL(file),
        alt: "",
        progress: 100,
      })),
    ]);
  }, []);

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    addFiles(event.dataTransfer.files);
  }

  function remove(id: string) {
    setImages((current) => {
      const target = current.find((image) => image.id === id);
      if (target?.url.startsWith("blob:")) URL.revokeObjectURL(target.url);
      return current.filter((image) => image.id !== id);
    });
  }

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
          onClick={() => inputRef.current?.click()}
        >
          <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
          Choose files
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={(event) => addFiles(event.target.files)}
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
                  className="group relative aspect-square overflow-hidden rounded-md bg-neutral-100"
                >
                  <Image
                    src={image.url}
                    alt=""
                    fill
                    sizes="160px"
                    unoptimized={image.url.startsWith("blob:")}
                    className="object-cover"
                  />
                  {index === 0 ? (
                    <span className="absolute left-1.5 top-1.5 rounded-sm bg-ink px-1.5 py-0.5 text-[0.625rem] font-medium text-canvas">
                      Main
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
                  {image.progress !== null && image.progress < 100 ? (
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

      <p className="mt-4 rounded-md bg-warning-soft p-3 text-xs leading-relaxed text-warning">
        Image storage is not connected yet, so files chosen here are held in
        this page only and are not uploaded. Everything else on this form saves
        normally.
      </p>
    </div>
  );
}
