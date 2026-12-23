import { cookies } from "next/headers";

/**
 * The visitor's session cookies, for an API call made while rendering on the
 * server.
 *
 * The shared client authenticates with `credentials: "include"`, which is a
 * browser concept: it tells *the browser* to attach its cookie jar. A server
 * render has no cookie jar, so without this the API sees an anonymous request
 * and answers 401 — which a page then reports as "not found", hiding a
 * perfectly valid order behind a 404.
 *
 * Only import this from a Server Component; `next/headers` is unavailable in
 * the browser bundle.
 */
export async function forwardedAuth(): Promise<RequestInit> {
  const cookie = (await cookies()).toString();
  return cookie ? { headers: { cookie } } : {};
}
