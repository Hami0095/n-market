import type {
  ImageNamespace,
  ImageStorageProvider,
} from "./image-storage.interface";

export class MockImageStorageProvider implements ImageStorageProvider {
  async upload(
    ownerId: string,
    bytes: Uint8Array,
    contentType: string,
    namespace: ImageNamespace = "store-logos",
  ) {
    if (!ownerId || bytes.length === 0 || !contentType)
      throw new Error("Invalid local upload");
    return { key: `mock/${namespace}/${ownerId}/${Date.now()}` };
  }

  getPublicUrl(key: string) {
    if (!key) throw new Error("Invalid public URL request");
    return `mock://local/${encodeURIComponent(key)}`;
  }
}
