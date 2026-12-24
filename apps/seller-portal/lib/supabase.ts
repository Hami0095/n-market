import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Supabase is only used to upload product images, which happens in the browser
 * when the seller picks a file. Building the client at module scope ran during
 * the production prerender of /products/new, where these variables are absent,
 * and failed `next build` with "supabaseUrl is required" -- so the seller
 * portal could not be built at all. Build it on first use instead.
 *
 * This mirrors apps/marketplace/lib/supabase.ts, which had the same problem.
 */
let client: SupabaseClient | null = null;

/**
 * Whether the browser keys are present. Presence only -- the key's shape is
 * not checked, because Supabase has replaced the legacy anon key with a
 * publishable key (`sb_publishable_...`) and both are valid here. The variable
 * keeps the older name so that the apps, turbo.json and the deploy
 * configuration do not all have to change with it.
 */
export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

export function getSupabase(): SupabaseClient {
  if (client) return client;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // A named failure, rather than the `!` assertions this file used to carry.
  // Those claimed configuration that was documented nowhere and turned a
  // missing variable into "supabaseUrl is required" from inside the SDK.
  if (!url || !anonKey) {
    throw new Error(
      "Image upload is not configured: set NEXT_PUBLIC_SUPABASE_URL and " +
        "NEXT_PUBLIC_SUPABASE_ANON_KEY to the project's publishable key.",
    );
  }

  client = createClient(url, anonKey);
  return client;
}

export const STORAGE_BUCKET = "Product Images";

/**
 * Upload a file to Supabase Storage and return its public URL.
 * Path: uploads/<uuid>.<ext>
 */
export async function uploadProductImage(
  file: File,
  onProgress?: (pct: number) => void,
): Promise<string> {
  const supabase = getSupabase();
  const ext = file.name.split(".").pop() ?? "jpg";
  const path = `uploads/${crypto.randomUUID()}.${ext}`;

  onProgress?.(30);

  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(path, file, { upsert: false, contentType: file.type });

  if (error) throw new Error(error.message);

  onProgress?.(100);

  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}
