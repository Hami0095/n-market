import type { ImageStorageProvider } from "./image-storage.interface";

export class MockImageStorageProvider implements ImageStorageProvider {
  async upload(ownerId: string, bytes: Uint8Array, contentType: string) {
    if (!ownerId || bytes.length === 0 || !contentType)
      throw new Error("Invalid local upload");
    return { key: `mock/${ownerId}/${Date.now()}` };
  }

  async getSignedUrl(key: string, expiresInSeconds: number) {
    if (!key || expiresInSeconds < 1)
      throw new Error("Invalid signed URL request");
    return `mock://local/${encodeURIComponent(key)}`;
  }
}
