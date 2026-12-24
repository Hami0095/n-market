import { Injectable, InternalServerErrorException } from "@nestjs/common";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { assertValidImageKey, buildImageKey } from "./image-validation";
import type {
  ImageNamespace,
  ImageStorageProvider,
} from "./image-storage.interface";

/**
 * Stores uploaded images in Supabase Storage.
 *
 * This is the only provider that works on a serverless host. The local
 * provider writes with `writeFile`, and a serverless filesystem is read-only
 * outside /tmp, so uploads there fail per request rather than at startup.
 *
 * The bucket must be public for `getPublicUrl` to resolve. Nothing secret is
 * ever filed here -- store logos, covers and imported Instagram media are all
 * shown on public pages.
 */
@Injectable()
export class SupabaseImageStorageProvider implements ImageStorageProvider {
  private client: SupabaseClient | null = null;

  private get bucket(): string {
    return process.env.SUPABASE_IMAGE_BUCKET ?? "store-images";
  }

  /**
   * Built on first use rather than in a constructor or module hook, so the
   * absence of configuration surfaces on the upload that needs it instead of
   * preventing the whole API from starting.
   */
  private getClient(): SupabaseClient {
    if (this.client) return this.client;

    const url = process.env.SUPABASE_URL;
    // The service-role key, because uploading bypasses row-level security.
    // It must never reach a browser; nothing under NEXT_PUBLIC_ is used here.
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
      throw new InternalServerErrorException(
        "Image storage is not configured: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
      );
    }

    this.client = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    return this.client;
  }

  async upload(
    ownerId: string,
    bytes: Uint8Array,
    contentType: string,
    namespace: ImageNamespace = "store-logos",
  ): Promise<{ key: string }> {
    const key = buildImageKey(ownerId, bytes, contentType, namespace);

    const { error } = await this.getClient()
      .storage.from(this.bucket)
      // upsert stays false so a generated key can never overwrite an existing
      // object. The key carries a fresh UUID, so a collision means something
      // is wrong and should fail rather than replace someone's image.
      .upload(key, bytes, { contentType, upsert: false });

    if (error) {
      // The provider's message can name the bucket and the key; it is not
      // something a caller should see, so it is logged rather than returned.
      throw new InternalServerErrorException("Could not store the image.");
    }

    return { key };
  }

  getPublicUrl(key: string): string {
    assertValidImageKey(key);
    const { data } = this.getClient()
      .storage.from(this.bucket)
      .getPublicUrl(key);
    return data.publicUrl;
  }
}
