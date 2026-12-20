export interface ImageStorageProvider {
  upload(
    ownerId: string,
    bytes: Uint8Array,
    contentType: string,
  ): Promise<{ key: string }>;
  getSignedUrl(key: string, expiresInSeconds: number): Promise<string>;
}
