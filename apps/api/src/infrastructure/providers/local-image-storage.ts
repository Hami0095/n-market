import { BadRequestException, Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import type {
  ImageNamespace,
  ImageStorageProvider,
} from "./image-storage.interface";

const extensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const maxImageBytes = 5 * 1024 * 1024;

/** Mirrors `ImageNamespace`, as a value the key regex can be built from. */
const namespaces = [
  "store-logos",
  "store-covers",
  "store-content",
  "instagram-profile",
] as const;

@Injectable()
export class LocalImageStorageProvider implements ImageStorageProvider {
  private readonly root = resolve(process.cwd(), "uploads");

  async upload(
    ownerId: string,
    bytes: Uint8Array,
    contentType: string,
    namespace: ImageNamespace = "store-logos",
  ) {
    const extension = extensions[contentType];
    if (
      !/^[0-9a-f-]{36}$/i.test(ownerId) ||
      !namespaces.includes(namespace) ||
      !extension ||
      bytes.length === 0 ||
      bytes.length > maxImageBytes ||
      !hasValidSignature(bytes, contentType)
    ) {
      throw new BadRequestException("Choose a valid PNG, JPEG, or WebP image.");
    }

    const key = `${namespace}/${ownerId}/${randomUUID()}.${extension}`;
    const destination = resolve(this.root, ...key.split("/"));
    if (!destination.startsWith(`${this.root}${sep}`)) {
      throw new BadRequestException("Invalid image path.");
    }
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, bytes, { flag: "wx" });
    return { key };
  }

  getPublicUrl(key: string) {
    const pattern = new RegExp(
      `^(?:${namespaces.join("|")})/[0-9a-f-]{36}/[0-9a-f-]{36}\\.(?:jpg|png|webp)$`,
      "i",
    );
    if (!pattern.test(key)) {
      throw new BadRequestException("Invalid image key.");
    }
    const baseUrl =
      process.env.API_PUBLIC_URL ??
      `http://localhost:${process.env.API_PORT ?? "3001"}`;
    const path = key.split("/").map(encodeURIComponent).join("/");
    return `${baseUrl.replace(/\/$/, "")}/uploads/${path}`;
  }
}

function hasValidSignature(bytes: Uint8Array, contentType: string) {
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
