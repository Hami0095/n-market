import type { Provider } from "@nestjs/common";
import { IMAGE_STORAGE_PROVIDER } from "./image-storage.interface";
import { usesLocalImageStorage } from "./image-storage.config";
import { LocalImageStorageProvider } from "./local-image-storage";
import { SupabaseImageStorageProvider } from "./supabase-image-storage";

/**
 * Chooses the image storage backend from configuration.
 *
 * Declared once and imported by every module that files images, so the
 * seller portal and the Instagram import can never end up on different
 * backends -- which would put a seller's logo and their imported media in
 * different places depending on which code path uploaded it.
 */
export const imageStorageProvider: Provider = {
  provide: IMAGE_STORAGE_PROVIDER,
  useClass: usesLocalImageStorage()
    ? LocalImageStorageProvider
    : SupabaseImageStorageProvider,
};
