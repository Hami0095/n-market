import { BadRequestException, Injectable } from "@nestjs/common";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { assertValidImageKey, buildImageKey } from "./image-validation";
import type {
  ImageNamespace,
  ImageStorageProvider,
} from "./image-storage.interface";

/**
 * Writes uploaded images to local disk, for development and container hosts.
 *
 * Not usable on a serverless host: the filesystem is read-only outside /tmp,
 * and anything written to /tmp is lost when the instance is recycled and is
 * invisible to every other instance. Use SupabaseImageStorageProvider there.
 *
 * Validation lives in ./image-validation and is shared with that provider, so
 * the content-type allowlist, the size cap and the magic-byte check cannot
 * drift apart between the two.
 */
@Injectable()
export class LocalImageStorageProvider implements ImageStorageProvider {
  private readonly root = resolve(process.cwd(), "uploads");

  async upload(
    ownerId: string,
    bytes: Uint8Array,
    contentType: string,
    namespace: ImageNamespace = "store-logos",
  ) {
    const key = buildImageKey(ownerId, bytes, contentType, namespace);

    const destination = resolve(this.root, ...key.split("/"));
    if (!destination.startsWith(`${this.root}${sep}`)) {
      throw new BadRequestException("Invalid image path.");
    }
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, bytes, { flag: "wx" });
    return { key };
  }

  getPublicUrl(key: string) {
    assertValidImageKey(key);
    const baseUrl =
      process.env.API_PUBLIC_URL ??
      `http://localhost:${process.env.API_PORT ?? "3001"}`;
    const path = key.split("/").map(encodeURIComponent).join("/");
    return `${baseUrl.replace(/\/$/, "")}/uploads/${path}`;
  }
}
