"use client";

import type { ContactType, UserContactSummary } from "@marketplace/types";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogPresence,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
} from "@marketplace/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail, Phone } from "lucide-react";
import { useState } from "react";
import { accountApi } from "../../lib/api";
import { SectionPanel, StatusLine } from "./section";

/** Email and phone contacts, their verification state, and adding new ones. */
export function ContactsSection() {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<{
    tone: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const [previewCode, setPreviewCode] = useState("");
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [removing, setRemoving] = useState<UserContactSummary | null>(null);

  const contacts = useQuery({
    queryKey: ["account", "contacts"],
    queryFn: accountApi.listContacts,
  });

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["account", "contacts"] });
    await queryClient.invalidateQueries({ queryKey: ["account", "profile"] });
  };

  const verify = useMutation({
    mutationFn: (contact: UserContactSummary) =>
      accountApi.verifyContact({
        type: contact.type,
        contact: contact.value,
        code: codes[contact.id] ?? "",
      }),
    onSuccess: async (_data, contact) => {
      setCodes((current) => ({ ...current, [contact.id]: "" }));
      setMessage({ tone: "success", text: "Contact verified." });
      await refresh();
    },
    onError: (error) =>
      setMessage({ tone: "error", text: accountApi.accountError(error) }),
  });

  const resend = useMutation({
    mutationFn: (contact: UserContactSummary) =>
      accountApi.resendVerification(contact.value),
    onSuccess: (result) => {
      setPreviewCode(result.delivery?.previewCode ?? "");
      setMessage({
        tone: "info",
        text: "If this contact still needs verification, a new code is on its way.",
      });
    },
    onError: (error) =>
      setMessage({ tone: "error", text: accountApi.accountError(error) }),
  });

  const primary = useMutation({
    mutationFn: (contactId: string) => accountApi.makeContactPrimary(contactId),
    onSuccess: async () => {
      setMessage({ tone: "success", text: "Primary contact updated." });
      await refresh();
    },
    onError: (error) =>
      setMessage({ tone: "error", text: accountApi.accountError(error) }),
  });

  const remove = useMutation({
    mutationFn: (contactId: string) => accountApi.removeContact(contactId),
    onSuccess: async () => {
      setRemoving(null);
      setMessage({ tone: "success", text: "Contact removed." });
      await refresh();
    },
    onError: (error) =>
      setMessage({ tone: "error", text: accountApi.accountError(error) }),
  });

  const rows = contacts.data ?? [];

  return (
    <div className="space-y-4">
      <SectionPanel
        title="Email and phone"
        description="Verified contacts are how you sign in and how sellers reach you about an order."
      >
        {contacts.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-16 rounded-md" />
            <Skeleton className="h-16 rounded-md" />
          </div>
        ) : rows.length === 0 ? (
          <p className="text-sm text-neutral-500">
            No contacts are on your account yet. Add an email or phone number
            below.
          </p>
        ) : (
          <ul className="divide-y divide-neutral-200">
            {rows.map((contact) => (
              <li key={contact.id} className="py-3.5 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-neutral-100 text-neutral-500"
                    >
                      {contact.type === "EMAIL" ? (
                        <Mail className="h-4 w-4" />
                      ) : (
                        <Phone className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm">{contact.value}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {contact.verifiedAt ? (
                          <Badge variant="success" size="sm">
                            Verified
                          </Badge>
                        ) : (
                          <Badge variant="warning" size="sm">
                            Not verified
                          </Badge>
                        )}
                        {contact.isPrimary ? (
                          <Badge variant="outline" size="sm">
                            Primary
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    {contact.verifiedAt && !contact.isPrimary ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={
                          primary.isPending && primary.variables === contact.id
                        }
                        onClick={() => primary.mutate(contact.id)}
                      >
                        Make primary
                      </Button>
                    ) : null}
                    {contact.isPrimary ? null : (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-neutral-500"
                        onClick={() => setRemoving(contact)}
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                </div>

                {!contact.verifiedAt ? (
                  <div className="mt-3 flex flex-wrap items-end gap-2 sm:pl-11">
                    <Input
                      inputSize="sm"
                      aria-label={`Verification code for ${contact.value}`}
                      placeholder="Verification code"
                      value={codes[contact.id] ?? ""}
                      onChange={(event) =>
                        setCodes((current) => ({
                          ...current,
                          [contact.id]: event.target.value,
                        }))
                      }
                      className="w-44 font-mono"
                    />
                    <Button
                      size="sm"
                      disabled={!codes[contact.id]}
                      loading={
                        verify.isPending && verify.variables?.id === contact.id
                      }
                      onClick={() => verify.mutate(contact)}
                    >
                      Verify
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={
                        resend.isPending && resend.variables?.id === contact.id
                      }
                      onClick={() => resend.mutate(contact)}
                    >
                      Resend code
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        {message ? (
          <div className="mt-4">
            <StatusLine tone={message.tone}>{message.text}</StatusLine>
          </div>
        ) : null}
        {previewCode ? (
          <p className="mt-2 text-xs text-neutral-500">
            Local development preview code:{" "}
            <code className="font-mono text-ink">{previewCode}</code>
          </p>
        ) : null}
      </SectionPanel>

      <AddContactPanel
        onAdded={async (code) => {
          setPreviewCode(code);
          setMessage({
            tone: "success",
            text: "Contact added. Verify it before using it to sign in.",
          });
          await refresh();
        }}
      />

      <Dialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
      >
        <DialogPresence open={removing !== null}>
          <DialogContent
            title="Remove this contact?"
            description={
              removing
                ? `${removing.value} will no longer be on your account, and you will not be able to sign in with it.`
                : undefined
            }
            size="sm"
          >
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setRemoving(null)}>
                Keep it
              </Button>
              <Button
                variant="danger"
                loading={remove.isPending}
                onClick={() => removing && remove.mutate(removing.id)}
              >
                Remove contact
              </Button>
            </div>
          </DialogContent>
        </DialogPresence>
      </Dialog>
    </div>
  );
}

function AddContactPanel({
  onAdded,
}: {
  onAdded: (previewCode: string) => Promise<void>;
}) {
  const [type, setType] = useState<ContactType>("EMAIL");
  const [value, setValue] = useState("");

  const add = useMutation({
    mutationFn: () => accountApi.addContact({ type, value: value.trim() }),
    onSuccess: async (result) => {
      setValue("");
      await onAdded(result.delivery.previewCode ?? "");
    },
  });

  return (
    <SectionPanel title="Add a contact" narrow>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          add.mutate();
        }}
      >
        <div className="w-32">
          <Select
            value={type}
            onValueChange={(next) => setType(next as ContactType)}
          >
            <SelectTrigger aria-label="Contact type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="EMAIL">Email</SelectItem>
              <SelectItem value="PHONE">Phone</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Input
          aria-label={
            type === "EMAIL" ? "New email address" : "New phone number"
          }
          type={type === "EMAIL" ? "email" : "tel"}
          inputMode={type === "EMAIL" ? "email" : "tel"}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={type === "EMAIL" ? "you@example.com" : "03XX XXXXXXX"}
          className="w-56"
          required
        />
        <Button type="submit" size="md" loading={add.isPending}>
          Add
        </Button>
      </form>
      {add.isError ? (
        <div className="mt-3">
          <StatusLine tone="error">
            {accountApi.accountError(add.error)}
          </StatusLine>
        </div>
      ) : null}
    </SectionPanel>
  );
}
