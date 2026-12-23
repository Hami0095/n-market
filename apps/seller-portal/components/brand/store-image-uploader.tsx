"use client";

import { Button, Card, cn, toast } from "@marketplace/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, UploadCloud } from "lucide-react";
import Image from "next/image";
import { useRef, useState, type DragEvent } from "react";
import { sellerApi } from "../../lib/api";

/** What the server accepts. Checked here too, so an obvious mistake costs no round trip. */
const accepted = ["image/jpeg", "image/png", "image/webp"];
const maxBytes = 5 * 1024 * 1024;

/**
 * Uploads the store's cover banner and logo.
 *
 * These are not part of the storefront draft: they are properties of the store
 * itself, so an upload takes effect at once and there is nothing to publish.
 * The copy says so, because every other control on this screen behaves the
 * opposite way.
 *
 * The preview shown is the URL the server returned, never a local object URL
 * standing in for one — a seller should see the image as it will actually be
 * served, not an optimistic placeholder that might not exist.
 */
export function StoreImageUploader({
  logoUrl,
  coverImageUrl,
}: {
  logoUrl: string | null;
  coverImageUrl: string | null;
}) {
  return (
    <Card padding="md">
      <h2 className="text-sm font-medium">Cover and logo</h2>
      <p className="mt-2 text-xs leading-relaxed text-neutral-500">
        These belong to your store, not to this draft, so a new image is live as
        soon as it uploads.
      </p>

      <div className="mt-4 grid gap-4">
        <ImageSlot
          kind="cover"
          label="Cover banner"
          hint="A wide photo across the top of your page. 1600×600 or larger reads best."
          url={coverImageUrl}
          aspect="aspect-[16/6]"
        />
        <ImageSlot
          kind="logo"
          label="Logo"
          hint="A small square mark. It sits over the cover."
          url={logoUrl}
          aspect="aspect-square w-24"
        />
      </div>
    </Card>
  );
}

function ImageSlot({
  kind,
  label,
  hint,
  url,
  aspect,
}: {
  kind: "logo" | "cover";
  label: string;
  hint: string;
  url: string | null;
  aspect: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const queryClient = useQueryClient();

  const upload = useMutation({
    mutationFn: (file: File) => sellerApi.uploadStoreImage(kind, file),
    onSuccess: () => {
      // The store query is what feeds both this preview and the storefront
      // preview beside it, so one invalidation updates both.
      void queryClient.invalidateQueries({ queryKey: ["seller-store"] });
      toast.success(`${label} updated`, {
        description: "Customers see it on your page now.",
      });
    },
    onError: (error) =>
      toast.error(`Couldn't upload your ${label.toLowerCase()}`, {
        description:
          error instanceof Error
            ? error.message
            : "Your current image is unchanged.",
      }),
  });

  function submit(file: File | undefined) {
    if (!file) return;
    if (!accepted.includes(file.type)) {
      toast.error("That file is not an image we can use", {
        description: "Choose a JPG, PNG or WebP.",
      });
      return;
    }
    if (file.size > maxBytes) {
      toast.error("That image is too large", {
        description: "The limit is 5 MB.",
      });
      return;
    }
    upload.mutate(file);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    submit(event.dataTransfer.files[0]);
  }

  const inputId = `store-image-${kind}`;

  return (
    <div>
      <label htmlFor={inputId} className="text-xs font-medium">
        {label}
      </label>
      <p className="mt-1 text-xs leading-relaxed text-neutral-500">{hint}</p>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={cn(
          "mt-2 overflow-hidden rounded-lg border-2 border-dashed transition-[border-color,background-color] duration-200",
          aspect,
          dragging
            ? "border-lime bg-lime/15"
            : "border-neutral-300 bg-neutral-50/60",
        )}
      >
        {url ? (
          <div className="relative h-full w-full">
            <Image
              src={url}
              alt=""
              fill
              sizes={kind === "cover" ? "640px" : "96px"}
              className={cn(
                "object-cover transition-opacity duration-200",
                upload.isPending && "opacity-50",
              )}
            />
          </div>
        ) : (
          <div className="grid h-full w-full place-items-center p-4 text-center">
            <UploadCloud
              className="h-5 w-5 text-neutral-400"
              aria-hidden="true"
            />
          </div>
        )}
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-2"
        loading={upload.isPending}
        loadingLabel="Uploading"
        onClick={() => inputRef.current?.click()}
      >
        <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
        {url ? `Replace ${label.toLowerCase()}` : `Add ${label.toLowerCase()}`}
      </Button>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accepted.join(",")}
        className="sr-only"
        onChange={(event) => {
          submit(event.target.files?.[0]);
          // Let the same file be chosen again after a failed attempt.
          event.target.value = "";
        }}
      />
    </div>
  );
}
