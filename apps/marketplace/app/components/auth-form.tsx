"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { apiClient } from "@marketplace/api-client";
import type { AuthResult } from "@marketplace/types";

export type AuthFormMode = "register" | "login" | "forgot" | "reset" | "verify";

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
