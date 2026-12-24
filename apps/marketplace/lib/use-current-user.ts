"use client";

import type { UserSummary } from "@marketplace/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { authApi } from "./api";

/** The cache key for the signed-in user. Exported so a sign-out can clear it. */
export const CURRENT_USER_KEY = ["current-user"] as const;

/**
 * The signed-in visitor, or null when there is no session.
 *
 * The session lives in an httpOnly cookie, so the browser cannot read it: the
 * only way to know who is signed in is to ask the API. `getCurrentUser` turns
 * a 401 into null, so an anonymous visitor is a normal answer here and not an
 * error.
 *
 * `status` matters as much as the user. Until the answer arrives nobody knows
 * whether there is a session, and a menu that guesses "signed out" in the
 * meantime tells a signed-in visitor to log in. Callers should render neither
 * state while `isPending`.
 */
export function useCurrentUser() {
  const query = useQuery<UserSummary | null>({
    queryKey: CURRENT_USER_KEY,
    queryFn: authApi.getCurrentUser,
    // The session does not change under us except when this tab changes it,
    // and every such place invalidates the key below.
    staleTime: 5 * 60_000,
    retry: false,
  });

  return {
    user: query.data ?? null,
    isSignedIn: Boolean(query.data),
    /** True until the API has answered. Neither signed in nor signed out yet. */
    isPending: query.isPending,
  };
}

/** Forgets the cached session, so the next read asks the API again. */
export function useRefreshCurrentUser(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY });
  };
}
