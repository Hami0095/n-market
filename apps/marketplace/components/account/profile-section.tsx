"use client";

import type { UserSummary } from "@marketplace/types";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Field,
  Input,
  Skeleton,
  initialsFrom,
} from "@marketplace/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { accountApi } from "../../lib/api";
import { SectionPanel, StatusLine } from "./section";

/** Name and profile image. Contacts are managed in their own section. */
export function ProfileSection() {
  const queryClient = useQueryClient();
  const profile = useQuery({
    queryKey: ["account", "profile"],
    queryFn: accountApi.getProfile,
  });

  const user = profile.data;
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!user) return;
    setFirstName(user.firstName ?? "");
    setLastName(user.lastName ?? "");
    setImageUrl(user.profileImageUrl ?? "");
  }, [user]);

  const save = useMutation({
    mutationFn: () =>
      accountApi.updateProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        profileImageUrl: imageUrl.trim() || null,
      }),
    onSuccess: (updated: UserSummary) => {
      queryClient.setQueryData(["account", "profile"], updated);
      setSaved(true);
    },
  });

  const dirty =
    user !== undefined &&
    (firstName !== (user.firstName ?? "") ||
      lastName !== (user.lastName ?? "") ||
      imageUrl !== (user.profileImageUrl ?? ""));

  if (profile.isLoading) {
    return (
      <SectionPanel title="Personal information" narrow>
        <div className="space-y-4">
          <Skeleton className="h-10 w-full rounded-md" />
          <Skeleton className="h-10 w-full rounded-md" />
        </div>
      </SectionPanel>
    );
  }

  return (
    <SectionPanel
      title="Personal information"
      description="The name we use on your orders and delivery notes."
      narrow
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          setSaved(false);
          save.mutate();
        }}
      >
        <div className="flex items-center gap-4">
          <Avatar size="lg" shape="squircle">
            {imageUrl ? <AvatarImage src={imageUrl} alt="" /> : null}
            <AvatarFallback>
              {initialsFrom(`${firstName} ${lastName}`.trim() || "Account")}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <Field
              label="Profile image URL"
              hint="Paste a link to an image. Uploads are not available yet."
            >
              {(field) => (
                <Input
                  {...field}
                  type="url"
                  inputMode="url"
                  value={imageUrl}
                  onChange={(event) => setImageUrl(event.target.value)}
                  placeholder="https://"
                />
              )}
            </Field>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name">
            {(field) => (
              <Input
                {...field}
                value={firstName}
                onChange={(event) => setFirstName(event.target.value)}
                autoComplete="given-name"
                required
              />
            )}
          </Field>
          <Field label="Last name">
            {(field) => (
              <Input
                {...field}
                value={lastName}
                onChange={(event) => setLastName(event.target.value)}
                autoComplete="family-name"
                required
              />
            )}
          </Field>
        </div>

        <div className="flex items-center gap-3 pt-1">
          <Button
            type="submit"
            size="sm"
            loading={save.isPending}
            disabled={!dirty}
          >
            Save changes
          </Button>
          {save.isError ? (
            <StatusLine tone="error">
              {accountApi.accountError(save.error)}
            </StatusLine>
          ) : saved ? (
            <StatusLine tone="success">Saved.</StatusLine>
          ) : null}
        </div>
      </form>

      {user ? <VerifiedSummary user={user} /> : null}
    </SectionPanel>
  );
}

function VerifiedSummary({ user }: { user: UserSummary }) {
  const contacts = useQuery({
    queryKey: ["account", "contacts"],
    queryFn: accountApi.listContacts,
    initialData: user.contacts,
  });

  const verified = contacts.data.filter((contact) => contact.verifiedAt);

  return (
    <div className="mt-6 border-t border-neutral-200 pt-5">
      <h3 className="text-xs font-medium text-neutral-500">
        Verified contacts
      </h3>
      {verified.length === 0 ? (
        <p className="mt-2 text-xs text-neutral-500">
          Nothing is verified yet. Verify an email or phone number so we can
          reach you about an order.
        </p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-2">
          {verified.map((contact) => (
            <li key={contact.id}>
              <Badge variant="outline" size="sm">
                {contact.value}
                {contact.isPrimary ? " · primary" : ""}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
