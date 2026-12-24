/**
 * Which image storage backend the API is wired to.
 *
 * `supabase` is the only option that works on a serverless host: the local
 * provider calls `writeFile`, and a serverless filesystem is read-only outside
 * /tmp, so every upload would fail at run time rather than at startup.
 *
 * The default is local, so existing development setups keep working untouched.
 */
export function usesLocalImageStorage(): boolean {
  return (process.env.IMAGE_STORAGE ?? "local").toLowerCase() !== "supabase";
}
