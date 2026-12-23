"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { apiClient } from "@marketplace/api-client";
import { getSupabase } from "../../../lib/supabase";

function CallbackHandler() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    async function handle() {
      // PKCE flow: code in query param
      const code = searchParams.get("code");
      if (code) {
        const { data, error } =
          await getSupabase().auth.exchangeCodeForSession(code);
        if (error || !data.session) {
          console.error(
            "[auth/callback] exchangeCodeForSession failed",
            error?.message,
          );
          router.replace("/login?error=oauth");
          return;
        }
        await apiClient.googleAuth(data.session.access_token);
        router.replace("/account");
        return;
      }

      // Implicit flow: tokens in URL hash fragment (#access_token=...)
      const hash = window.location.hash.slice(1);
      if (hash) {
        const params = new URLSearchParams(hash);
        const accessToken = params.get("access_token");
        if (accessToken) {
          await apiClient.googleAuth(accessToken);
          router.replace("/account");
          return;
        }
      }

      console.error(
        "[auth/callback] no code or token found",
        window.location.href,
      );
      router.replace("/login?error=oauth");
    }
    handle().catch((err) => {
      console.error("[auth/callback] unexpected error", err);
      router.replace("/login?error=oauth");
    });
  }, [router, searchParams]);

  return (
    <main className="page identity-page">
      <section className="identity-panel">
        <p className="identity-eyebrow">N-MARKETPLACE ACCOUNT</p>
        <h1>Signing you in…</h1>
        <p className="identity-message" role="status">
          Please wait while we complete your sign-in.
        </p>
      </section>
    </main>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense>
      <CallbackHandler />
    </Suspense>
  );
}
