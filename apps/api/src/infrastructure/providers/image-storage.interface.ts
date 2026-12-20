export const IMAGE_STORAGE_PROVIDER = "IMAGE_STORAGE_PROVIDER";

export interface ImageStorageProvider {
  upload(
    ownerId: string,
    bytes: Uint8Array,
    contentType: string,
  ): Promise<{ key: string }>;
  getPublicUrl(key: string): string;
}
