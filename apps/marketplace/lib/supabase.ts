import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Supabase is only used for OAuth sign-in, which happens in the browser in
 * response to a click. Building the client at module scope would run during
 * the production prerender, where these variables are absent, and fail the
 * build. Build it on first use instead.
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

  if (!url || !anonKey) {
    throw new Error(
      "Supabase sign-in is not configured: set NEXT_PUBLIC_SUPABASE_URL and " +
        "NEXT_PUBLIC_SUPABASE_ANON_KEY to the project's publishable key.",
    );
  }

  client = createClient(url, anonKey);
  return client;
}
