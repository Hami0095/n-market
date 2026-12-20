"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiClient } from "@marketplace/api-client";
import type {
  AddressSummary,
  ContactType,
  UserContactSummary,
  UserSummary,
} from "@marketplace/types";

export function AccountDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<UserSummary | null>(null);
  const [contacts, setContacts] = useState<UserContactSummary[]>([]);
  const [addresses, setAddresses] = useState<AddressSummary[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [deliveryCode, setDeliveryCode] = useState("");
  const [verificationCodes, setVerificationCodes] = useState<
    Record<string, string>
  >({});
  const [editingAddress, setEditingAddress] = useState<string | null>(null);

  const loadAccount = useCallback(async () => {
    try {
      const [profile, contactList, addressList] = await Promise.all([
        apiClient.me(),
        apiClient.request<UserContactSummary[]>("/users/me/contacts"),
        apiClient.addresses(),
      ]);
      setUser(profile);
      setContacts(contactList);
      setAddresses(addressList);
    } catch (reason) {
      if (isStatus(reason, 401)) {
        router.replace("/login?next=account");
        return;
      }
      setError("We could not load your account. Please try again.");
    }
  }, [router]);

  useEffect(() => {
    void loadAccount();
    if (
      new URLSearchParams(window.location.search).get("notice") ===
      "seller-profile-required"
    ) {
      setNotice(
        "Seller tools are available after your seller profile is created.",
      );
    }
  }, [loadAccount]);

  async function submit(
    event: FormEvent<HTMLFormElement>,
    operation: () => Promise<void>,
  ) {
    event.preventDefault();
    await runOperation(operation);
  }

  async function runOperation(operation: () => Promise<void>) {
    setError("");
    setNotice("");
    setDeliveryCode("");
    setBusy(true);
    try {
      await operation();
    } catch (reason) {
      setError(friendlyError(reason));
    } finally {
      setBusy(false);
    }
  }

  async function updateProfile(event: FormEvent<HTMLFormElement>) {
    const form = new FormData(event.currentTarget);
    const firstName = field(form, "firstName");
    const lastName = field(form, "lastName");
    const profileImageUrl = field(form, "profileImageUrl");
    const updated = await apiClient.request<UserSummary>("/users/me", {
      method: "PATCH",
      body: JSON.stringify({
        firstName,
        lastName,
        profileImageUrl: profileImageUrl || null,
      }),
    });
    setUser(updated);
    setNotice("Profile saved.");
  }

  async function addContact(event: FormEvent<HTMLFormElement>) {
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const type = field(form, "type") as ContactType;
    const value = field(form, "value");
    const result = await apiClient.request<{
      delivery: { status: string; previewCode?: string };
    }>("/users/me/contacts", {
      method: "POST",
      body: JSON.stringify({ type, value }),
    });
    setDeliveryCode(result.delivery.previewCode ?? "");
    setNotice("Contact added. Verify it before using it to sign in.");
    formElement.reset();
    await loadAccount();
  }

  async function verifyContact(contact: UserContactSummary) {
    const code = verificationCodes[contact.id];
    if (!code) {
      setError("Enter the verification code first.");
      return;
    }
    await apiClient.request(
      contact.type === "EMAIL" ? "/auth/verify-email" : "/auth/verify-phone",
      {
        method: "POST",
        body: JSON.stringify({ contact: contact.value, code }),
      },
    );
    setNotice("Contact verified.");
    setVerificationCodes((current) => ({ ...current, [contact.id]: "" }));
    await loadAccount();
  }

  async function resendVerification(contact: UserContactSummary) {
    const response = await apiClient.request<{
      delivery?: { previewCode?: string; status: string };
    }>("/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify({ identifier: contact.value }),
    });
    setDeliveryCode(response.delivery?.previewCode ?? "");
    setNotice("If verification is needed, instructions are available.");
  }

  async function makePrimary(contactId: string) {
    await apiClient.request(`/users/me/contacts/${contactId}/primary`, {
      method: "PATCH",
    });
    setNotice("Primary contact updated.");
    await loadAccount();
  }

  async function removeContact(contactId: string) {
    if (!window.confirm("Remove this contact from your account?")) return;
    await apiClient.request(`/users/me/contacts/${contactId}`, {
      method: "DELETE",
    });
    setNotice("Contact removed.");
    await loadAccount();
  }

  async function createAddress(event: FormEvent<HTMLFormElement>) {
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    await apiClient.request("/users/me/addresses", {
      method: "POST",
      body: JSON.stringify(addressPayload(form)),
    });
    formElement.reset();
    setNotice("Address saved.");
    await loadAccount();
  }

  async function updateAddress(
    event: FormEvent<HTMLFormElement>,
    addressId: string,
  ) {
    const form = new FormData(event.currentTarget);
    const payload = addressPayload(form, false);
    await apiClient.request(`/users/me/addresses/${addressId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    setEditingAddress(null);
    setNotice("Address updated.");
    await loadAccount();
  }

  async function makeDefault(addressId: string) {
    await apiClient.request(`/users/me/addresses/${addressId}/default`, {
      method: "PATCH",
    });
    setNotice("Default address updated.");
    await loadAccount();
  }

  async function removeAddress(addressId: string) {
    if (!window.confirm("Remove this address?")) return;
    await apiClient.request(`/users/me/addresses/${addressId}`, {
      method: "DELETE",
    });
    setNotice("Address removed.");
    await loadAccount();
  }

  async function signOut() {
    await apiClient.logout();
    router.replace("/login");
  }

  if (!user) {
    return (
      <main className="page">
        <p role="status">{error || "Loading your account…"}</p>
      </main>
    );
  }

  return (
    <main className="page">
      <div className="identity-dashboard">
        <header className="identity-section">
          <div className="identity-item">
            <div>
              <p className="identity-eyebrow">MY ACCOUNT</p>
              <h1>
                {user.firstName ? `Hello, ${user.firstName}` : "Your account"}
              </h1>
              <p>
                Manage your profile, verified contacts and delivery addresses.
              </p>
            </div>
            <button className="identity-text-button" onClick={signOut}>
              Sign out
            </button>
          </div>
          {notice && (
            <p className="identity-message" role="status">
              {notice}
            </p>
          )}
          {error && (
            <p className="identity-error" role="alert">
              {error}
            </p>
          )}
          {deliveryCode && (
            <p className="identity-delivery">
              Local verification preview code: <code>{deliveryCode}</code>
            </p>
          )}
        </header>

        <section className="identity-section">
          <h2>Profile</h2>
          <form
            className="identity-form"
            onSubmit={(event) => void submit(event, () => updateProfile(event))}
          >
            <label>
              First name
              <input
                name="firstName"
                defaultValue={user.firstName ?? ""}
                required
              />
            </label>
            <label>
              Last name
              <input
                name="lastName"
                defaultValue={user.lastName ?? ""}
                required
              />
            </label>
            <label>
              Profile image URL
              <input
                name="profileImageUrl"
                type="url"
                defaultValue={user.profileImageUrl ?? ""}
              />
            </label>
            <button className="ui-button" disabled={busy}>
              Save profile
            </button>
          </form>
        </section>

        <section className="identity-section">
          <h2>Contact methods</h2>
          {contacts.map((contact) => (
            <article className="identity-item" key={contact.id}>
              <div>
                <strong>{contact.type === "EMAIL" ? "Email" : "Phone"}</strong>
                <div>{contact.value}</div>
                <small>
                  {contact.verifiedAt ? "Verified" : "Not verified"}
                  {contact.isPrimary ? " · Primary" : ""}
                </small>
              </div>
              <div className="identity-contact-actions">
                {!contact.verifiedAt ? (
                  <>
                    <input
                      aria-label={`Verification code for ${contact.value}`}
                      placeholder="Verification code"
                      value={verificationCodes[contact.id] ?? ""}
                      onChange={(event) =>
                        setVerificationCodes((current) => ({
                          ...current,
                          [contact.id]: event.target.value,
                        }))
                      }
                    />
                    <button
                      className="identity-text-button"
                      disabled={busy}
                      onClick={() =>
                        void runOperation(() => verifyContact(contact))
                      }
                    >
                      Verify
                    </button>
                    <button
                      className="identity-text-button"
                      disabled={busy}
                      onClick={() =>
                        void runOperation(() => resendVerification(contact))
                      }
                    >
                      Resend code
                    </button>
                  </>
                ) : (
                  !contact.isPrimary && (
                    <button
                      className="identity-text-button"
                      disabled={busy}
                      onClick={() =>
                        void runOperation(() => makePrimary(contact.id))
                      }
                    >
                      Make primary
                    </button>
                  )
                )}
                <button
                  className="identity-text-button"
                  disabled={busy}
                  onClick={() =>
                    void runOperation(() => removeContact(contact.id))
                  }
                >
                  Remove
                </button>
              </div>
            </article>
          ))}
          <form
            className="identity-form"
            onSubmit={(event) => void submit(event, () => addContact(event))}
          >
            <label>
              Add contact
              <select name="type">
                <option value="EMAIL">Email</option>
                <option value="PHONE">Phone</option>
              </select>
            </label>
            <input name="value" aria-label="New email or phone" required />
            <button className="ui-button" disabled={busy}>
              Add contact
            </button>
          </form>
        </section>

        <section className="identity-section">
          <h2>Delivery addresses</h2>
          {addresses.length === 0 && (
            <p className="identity-empty">You have not saved an address yet.</p>
          )}
          {addresses.map((address) => (
            <article className="identity-item" key={address.id}>
              {editingAddress === address.id ? (
                <AddressForm
                  address={address}
                  busy={busy}
                  onCancel={() => setEditingAddress(null)}
                  onSubmit={(event) =>
                    void submit(event, () => updateAddress(event, address.id))
                  }
                />
              ) : (
                <>
                  <div>
                    <strong>{address.fullName ?? "Address"}</strong>
                    {address.isDefault && <small> · Default</small>}
                    <div>
                      {address.line1}
                      {address.line2 ? `, ${address.line2}` : ""}
                    </div>
                    <div>
                      {address.city}, {address.province} {address.postalCode}
                    </div>
                    <small>
                      {address.phone} · {address.country}
                    </small>
                  </div>
                  <div className="identity-actions">
                    {!address.isDefault && (
                      <button
                        className="identity-text-button"
                        disabled={busy}
                        onClick={() =>
                          void runOperation(() => makeDefault(address.id))
                        }
                      >
                        Make default
                      </button>
                    )}
                    <button
                      className="identity-text-button"
                      onClick={() => setEditingAddress(address.id)}
                    >
                      Edit
                    </button>
                    <button
                      className="identity-text-button"
                      disabled={busy}
                      onClick={() =>
                        void runOperation(() => removeAddress(address.id))
                      }
                    >
                      Remove
                    </button>
                  </div>
                </>
              )}
            </article>
          ))}
          <h3>Add an address</h3>
          <AddressForm
            busy={busy}
            onCancel={() => undefined}
            onSubmit={(event) => void submit(event, () => createAddress(event))}
          />
        </section>
      </div>
    </main>
  );
}

function AddressForm({
  address,
  busy,
  onCancel,
  onSubmit,
}: {
  address?: AddressSummary;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <form className="identity-address-form" onSubmit={onSubmit}>
      <input
        name="fullName"
        placeholder="Full name"
        required
        defaultValue={address?.fullName ?? ""}
      />
      <input
        name="phone"
        type="tel"
        placeholder="Phone"
        required
        defaultValue={address?.phone ?? ""}
      />
      <input
        name="label"
        placeholder="Label (Home, Office)"
        defaultValue={address?.label ?? ""}
      />
      <input
        name="line1"
        placeholder="Address line 1"
        required
        defaultValue={address?.line1 ?? ""}
      />
      <input
        name="line2"
        placeholder="Address line 2"
        defaultValue={address?.line2 ?? ""}
      />
      <input
        name="city"
        placeholder="City"
        required
        defaultValue={address?.city ?? ""}
      />
      <input
        name="province"
        placeholder="Province"
        required
        defaultValue={address?.province ?? ""}
      />
      <input
        name="postalCode"
        placeholder="Postal code"
        required
        defaultValue={address?.postalCode ?? ""}
      />
      <input
        name="country"
        placeholder="Country"
        required
        defaultValue={address?.country ?? "Pakistan"}
      />
      <textarea
        className="wide"
        name="deliveryInstructions"
        placeholder="Delivery instructions (optional)"
        defaultValue={address?.deliveryInstructions ?? ""}
      />
      {!address && (
        <label className="wide">
          <input name="isDefault" type="checkbox" value="true" />
          Make this the default address
        </label>
      )}
      <div className="identity-actions wide">
        <button className="ui-button" disabled={busy}>
          {address ? "Save address" : "Add address"}
        </button>
        {address && (
          <button
            type="button"
            className="identity-text-button"
            onClick={onCancel}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function addressPayload(form: FormData, includeDefault = true) {
  const value = (name: string) => String(form.get(name) ?? "").trim();
  return {
    fullName: value("fullName"),
    phone: value("phone"),
    label: value("label") || undefined,
    line1: value("line1"),
    line2: value("line2") || undefined,
    city: value("city"),
    province: value("province"),
    postalCode: value("postalCode"),
    country: value("country") || "Pakistan",
    deliveryInstructions: value("deliveryInstructions") || undefined,
    ...(includeDefault ? { isDefault: form.get("isDefault") === "true" } : {}),
  };
}

function field(form: FormData, name: string) {
  return String(form.get(name) ?? "").trim();
}

function isStatus(reason: unknown, status: number) {
  return (
    typeof reason === "object" &&
    reason !== null &&
    "status" in reason &&
    reason.status === status
  );
}

function friendlyError(reason: unknown) {
  if (isStatus(reason, 401))
    return "Your session expired. Please sign in again.";
  if (isStatus(reason, 409))
    return "That information conflicts with another account detail.";
  if (isStatus(reason, 429))
    return "Too many attempts. Please wait a moment and try again.";
  if (isStatus(reason, 400)) return "Check the information and try again.";
  return "We could not save that change. Please try again.";
}
