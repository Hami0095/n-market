"use client";

import { Button, Skeleton } from "@marketplace/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { accountApi } from "../../lib/api";
import { SectionPanel, StatusLine } from "./section";

/**
 * Password and security.
 *
 * The API has no change-password endpoint and no session list, so this offers
 * the one thing it can genuinely do: send a reset link to a verified contact.
 * No form is shown that would fail on submit.
 */
export function SecuritySection() {
  const [previewCode, setPreviewCode] = useState("");
  const contacts = useQuery({
    queryKey: ["account", "contacts"],
    queryFn: accountApi.listContacts,
  });

  const verified = (contacts.data ?? []).filter(
    (contact) => contact.verifiedAt,
  );
  const target =
    verified.find((contact) => contact.isPrimary) ?? verified[0] ?? null;

  const reset = useMutation({
    mutationFn: (identifier: string) =>
      accountApi.requestPasswordReset(identifier),
    onSuccess: (result) => setPreviewCode(result.delivery?.previewCode ?? ""),
  });

  return (
    <SectionPanel
      title="Password"
      description="Change your password through a reset link sent to a verified contact."
      narrow
    >
      {contacts.isLoading ? (
        <Skeleton className="h-10 w-64 rounded-md" />
      ) : target === null ? (
        <p className="text-sm leading-relaxed text-neutral-500">
          You need a verified email or phone number before you can reset your
          password. Verify one under{" "}
          <span className="text-ink">Email and phone</span> first.
        </p>
      ) : (
        <div className="space-y-3">
          <p className="text-sm leading-relaxed text-neutral-500">
            We will send reset instructions to{" "}
            <span className="text-ink">{target.value}</span>.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              size="sm"
              variant="outline"
              loading={reset.isPending}
              onClick={() => reset.mutate(target.value)}
            >
              Send reset link
            </Button>
            {reset.isError ? (
              <StatusLine tone="error">
                {accountApi.accountError(reset.error)}
              </StatusLine>
            ) : reset.isSuccess ? (
              <StatusLine tone="success">
                Sent. Check{" "}
                {target.type === "EMAIL" ? "your inbox" : "your messages"}.
              </StatusLine>
            ) : null}
          </div>
          {previewCode ? (
            <p className="text-xs text-neutral-500">
              Local development preview code:{" "}
              <code className="font-mono text-ink">{previewCode}</code>
            </p>
          ) : null}
        </div>
      )}
    </SectionPanel>
  );
}
