import { BadRequestException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { ImageNamespace } from "./image-storage.interface";

export const imageExtensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const maxImageBytes = 5 * 1024 * 1024;

/** Mirrors `ImageNamespace`, as a value the key regex can be built from. */
export const imageNamespaces = [
  "store-logos",
  "store-covers",
  "store-content",
  "instagram-profile",
] as const;

/**
 * Validates an upload and returns the key it should be stored under.
 *
 * Shared by every storage provider rather than reimplemented per backend: the
 * content-type allowlist, the size cap and the magic-byte check are security
 * properties, and a second provider that quietly omitted one would be a hole
 * that only appears in the environment using it.
 */
export function buildImageKey(
  ownerId: string,
  bytes: Uint8Array,
  contentType: string,
  namespace: ImageNamespace,
): string {
  const extension = imageExtensions[contentType];
  if (
    !/^[0-9a-f-]{36}$/i.test(ownerId) ||
    !imageNamespaces.includes(namespace) ||
    !extension ||
    bytes.length === 0 ||
    bytes.length > maxImageBytes ||
    !hasValidSignature(bytes, contentType)
  ) {
    throw new BadRequestException("Choose a valid PNG, JPEG, or WebP image.");
  }
  return `${namespace}/${ownerId}/${randomUUID()}.${extension}`;
}

/**
 * Rejects a key that does not match what `buildImageKey` produces. Keys reach
 * `getPublicUrl` from the database, so this guards against a stored value
 * being used to build a URL that points somewhere else.
 */
export function assertValidImageKey(key: string): void {
  const pattern = new RegExp(
    `^(?:${imageNamespaces.join("|")})/[0-9a-f-]{36}/[0-9a-f-]{36}\\.(?:jpg|png|webp)$`,
    "i",
  );
  if (!pattern.test(key)) {
    throw new BadRequestException("Invalid image key.");
  }
}

/**
 * Checks the file's magic bytes against its declared content type, so a
 * caller cannot pass arbitrary bytes off as an image by setting the header.
 */
export function hasValidSignature(
  bytes: Uint8Array,
  contentType: string,
): boolean {
  if (contentType === "image/png") {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  if (contentType === "image/jpeg") {
    return (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  }
  return (
    contentType === "image/webp" &&
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  );
}
