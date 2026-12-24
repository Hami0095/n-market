export const IMAGE_STORAGE_PROVIDER = "IMAGE_STORAGE_PROVIDER";

/**
 * Where an uploaded image is filed.
 *
 * A closed set, not a free-form path: the namespace becomes part of the key on
 * disk, so letting callers choose it freely would let one build a key that
 * escapes the uploads root.
 */
export type ImageNamespace =
  "store-logos" | "store-covers" | "store-content" | "instagram-profile";

export interface ImageStorageProvider {
  upload(
    ownerId: string,
    bytes: Uint8Array,
    contentType: string,
    /** Defaults to `store-logos`, which is what existing callers expect. */
    namespace?: ImageNamespace,
  ): Promise<{ key: string }>;
  getPublicUrl(key: string): string;
}
