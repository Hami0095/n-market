"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { apiClient } from "@marketplace/api-client";
import type { AuthResult } from "@marketplace/types";
import { getSupabase, isSupabaseConfigured } from "../../lib/supabase";

export type AuthFormMode = "register" | "login" | "forgot" | "reset" | "verify";

/**
 * Whether this build can offer Google sign-in at all.
 *
 * Read once at module scope: Next inlines NEXT_PUBLIC_* at build time, so the
 * value is identical on the server and in the browser and cannot cause a
 * hydration mismatch.
 */
const googleAvailable = isSupabaseConfigured();

export function AuthForm({ mode }: { mode: AuthFormMode }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AuthResult | undefined>();
  const [delivery, setDelivery] = useState<AuthResult["delivery"]>();
  const [contact, setContact] = useState("");
  const [contactType, setContactType] = useState<"EMAIL" | "PHONE">("EMAIL");

  useEffect(() => {
    const search = new URLSearchParams(window.location.search);
    setContact(search.get("contact") ?? "");
    setContactType(search.get("type") === "PHONE" ? "PHONE" : "EMAIL");
    if (search.get("error") === "oauth") {
      setError("Google sign-in failed. Please try again.");
    }
    if (mode === "login" && search.get("next") === "seller") {
      void apiClient
        .me()
        .then((user) => {
          if (user.roles.includes("SELLER") && user.sellerProfile) {
            window.location.assign(
              process.env.NEXT_PUBLIC_SELLER_PORTAL_URL ??
                "http://localhost:3002",
            );
          } else {
            setError("A seller profile is required to use the seller portal.");
          }
        })
        .catch(() => undefined);
    }
  }, [mode]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();

    try {
      if (mode === "register") {
        const registered = await apiClient.register({
          email: value("email"),
          phone: value("phone"),
          password: value("password"),
          firstName: value("firstName") || undefined,
          lastName: value("lastName") || undefined,
        });
        setResult(registered);
        setMessage(
          "Account created. Verify your email and phone to finish setup.",
        );
      } else if (mode === "login") {
        const signedIn = await apiClient.login({
          identifier: value("identifier"),
          password: value("password"),
        });
        if (
          new URLSearchParams(window.location.search).get("next") === "seller"
        ) {
          const sellerPortal =
            process.env.NEXT_PUBLIC_SELLER_PORTAL_URL ??
            "http://localhost:3002";
          window.location.assign(
            signedIn.user.roles.includes("SELLER") &&
              signedIn.user.sellerProfile
              ? sellerPortal
              : `${sellerPortal}/onboarding`,
          );
        } else {
          router.push("/account");
        }
      } else if (mode === "forgot") {
        const response = await apiClient.request<{
          message: string;
          delivery?: NonNullable<AuthResult["delivery"]>[number];
        }>("/auth/forgot-password", {
          method: "POST",
          body: JSON.stringify({ identifier: value("identifier") }),
        });
        setMessage(response.message);
        setDelivery(response.delivery ? [response.delivery] : undefined);
      } else if (mode === "reset") {
        await apiClient.request("/auth/reset-password", {
          method: "POST",
          body: JSON.stringify({
            identifier: value("identifier"),
            code: value("code"),
            password: value("password"),
          }),
        });
        setMessage("Password updated. You can now sign in.");
      } else {
        const path =
          contactType === "EMAIL" ? "/auth/verify-email" : "/auth/verify-phone";
        await apiClient.request(path, {
          method: "POST",
          body: JSON.stringify({
            contact: value("contact"),
            code: value("code"),
          }),
        });
        setMessage(`${contactType === "EMAIL" ? "Email" : "Phone"} verified.`);
      }
    } catch (reason) {
      setError(friendlyError(reason));
    } finally {
      setBusy(false);
    }
  }

  async function signInWithGoogle() {
    setBusy(true);
    setError("");
    try {
      const { error: oauthError } = await getSupabase().auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (oauthError) {
        setError("Google sign-in failed. Please try again.");
        setBusy(false);
      }
    } catch {
      // getSupabase() throws when the deployment has no Supabase keys. Say so
      // here rather than letting it surface as an unhandled error.
      setError(
        "Google sign-in is not available here. Use your email or phone instead.",
      );
      setBusy(false);
    }
  }

  async function resend() {
    setBusy(true);
    setError("");
    try {
      const response = await apiClient.request<{
        message: string;
        delivery?: NonNullable<AuthResult["delivery"]>[number];
      }>("/auth/resend-verification", {
        method: "POST",
        body: JSON.stringify({ identifier: contact }),
      });
      setMessage(response.message);
      setDelivery(response.delivery ? [response.delivery] : undefined);
    } catch (reason) {
      setError(friendlyError(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="identity-panel">
      <p className="identity-eyebrow">N-MARKETPLACE ACCOUNT</p>
      <h1>{heading(mode)}</h1>
      {message && (
        <p className="identity-message" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="identity-error" role="alert">
          {error}
        </p>
      )}
      {(mode === "login" || mode === "register") &&
        !result &&
        googleAvailable && (
          <>
            <button
              type="button"
              className="ui-button ui-button--outline identity-google-btn"
              onClick={signInWithGoogle}
              disabled={busy}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 48 48"
                aria-hidden="true"
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.18 1.48-4.97 2.31-8.16 2.31-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
              Continue with Google
            </button>
            <div className="identity-divider">
              <span>or</span>
            </div>
          </>
        )}
      {mode === "register" && result ? (
        <div className="identity-delivery">
          <p>
            Verification delivery is in development mode. Use the local preview
            codes below.
          </p>
          {result.delivery?.map((item) => (
            <p key={item.type}>
              {item.type === "EMAIL" ? "Email" : "Phone"} code:{" "}
              <code>{item.previewCode ?? "Provider not configured"}</code>
            </p>
          ))}
          <Link href="/verify">Continue to verification</Link>
        </div>
      ) : (
        <form className="identity-form" onSubmit={submit}>
          {mode === "register" && (
            <>
              <label>
                First name
                <input name="firstName" autoComplete="given-name" />
              </label>
              <label>
                Last name
                <input name="lastName" autoComplete="family-name" />
              </label>
              <label>
                Email
                <input
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                />
              </label>
              <label>
                Phone
                <input
                  name="phone"
                  type="tel"
                  required
                  placeholder="+92 300 1234567"
                  autoComplete="tel"
                />
              </label>
              <label>
                Password
                <input
                  name="password"
                  type="password"
                  required
                  minLength={12}
                  autoComplete="new-password"
                />
              </label>
            </>
          )}
          {mode === "login" && (
            <>
              <label>
                Email or phone
                <input
                  name="identifier"
                  required
                  autoComplete="username"
                  value={contact}
                  onChange={(event) => setContact(event.target.value)}
                />
              </label>
              <label>
                Password
                <input
                  name="password"
                  type="password"
                  required
                  autoComplete="current-password"
                />
              </label>
            </>
          )}
          {(mode === "forgot" || mode === "reset") && (
            <label>
              Verified email or phone
              <input name="identifier" required autoComplete="username" />
            </label>
          )}
          {mode === "reset" && (
            <>
              <label>
                Reset code
                <input name="code" required autoComplete="one-time-code" />
              </label>
              <label>
                New password
                <input
                  name="password"
                  type="password"
                  required
                  minLength={12}
                  autoComplete="new-password"
                />
              </label>
            </>
          )}
          {mode === "verify" && (
            <>
              <label>
                Contact type
                <select
                  value={contactType}
                  onChange={(event) =>
                    setContactType(event.target.value as "EMAIL" | "PHONE")
                  }
                >
                  <option value="EMAIL">Email</option>
                  <option value="PHONE">Phone</option>
                </select>
              </label>
              <label>
                Email or phone
                <input
                  name="contact"
                  required
                  value={contact}
                  onChange={(event) => setContact(event.target.value)}
                />
              </label>
              <label>
                Verification code
                <input name="code" required autoComplete="one-time-code" />
              </label>
            </>
          )}
          <button className="ui-button" type="submit" disabled={busy}>
            {busy ? "Please wait…" : actionLabel(mode)}
          </button>
        </form>
      )}
      {mode === "verify" && (
        <button
          className="identity-text-button"
          onClick={resend}
          disabled={busy || !contact}
        >
          Resend verification code
        </button>
      )}
      <nav className="identity-links" aria-label="Account options">
        {mode !== "login" && <Link href="/login">Sign in</Link>}
        {mode !== "register" && <Link href="/register">Create account</Link>}
        {mode !== "forgot" && mode !== "reset" && (
          <Link href="/forgot-password">Forgot password?</Link>
        )}
        {mode === "forgot" && (
          <Link href="/reset-password">Enter reset code</Link>
        )}
      </nav>
      {delivery?.map((item) => (
        <p className="identity-delivery" key={item.type}>
          Local {item.type === "EMAIL" ? "email" : "phone"} preview code:{" "}
          <code>
            {item.previewCode ?? "Verification provider is not configured."}
          </code>
        </p>
      ))}
    </section>
  );
}

function heading(mode: AuthFormMode) {
  return {
    register: "Create your account",
    login: "Welcome back",
    forgot: "Reset your password",
    reset: "Choose a new password",
    verify: "Verify your contact",
  }[mode];
}

function actionLabel(mode: AuthFormMode) {
  return {
    register: "Create account",
    login: "Sign in",
    forgot: "Send reset instructions",
    reset: "Update password",
    verify: "Verify contact",
  }[mode];
}

function friendlyError(reason: unknown) {
  if (typeof reason === "object" && reason !== null && "status" in reason) {
    if (reason.status === 401)
      return "Those sign-in details could not be verified.";
    if (reason.status === 409) return "That contact detail is already in use.";
    if (reason.status === 429)
      return "Too many attempts. Please wait a moment and try again.";
    if (reason.status === 400) return "Check the information and try again.";
  }
  return "We could not complete that request. Please try again.";
}
