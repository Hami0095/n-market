"use client";

import {
  Badge,
  Button,
  Card,
  InstagramGlyph,
  Separator,
  Skeleton,
  SwitchRow,
  formatRelative,
  toast,
} from "@marketplace/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, RefreshCw } from "lucide-react";
import Image from "next/image";
import { instagramApi } from "../../lib/api";

/**
 * The seller's Instagram profile, as imported.
 *
 * Three things this screen is careful about.
 *
 * It never presents imported information as the seller's own. The bio and
 * photo here came from Instagram and are shown as a preview of Instagram,
 * beside — never in place of — the store branding the seller wrote themselves.
 *
 * A field Instagram did not return says so. It is not rendered as an empty
 * box, which a seller would read as "my bio is blank", nor filled in from
 * their store. `biography` in particular is not documented for this kind of
 * Instagram connection, so its absence is normal and is explained rather than
 * reported as a fault.
 *
 * Nothing becomes public without the seller turning it on. Both switches start
 * off, each is independent, and turning one off puts their own text back the
 * moment it saves — their store bio and logo were never overwritten.
 */
export function InstagramProfileCard() {
  const queryClient = useQueryClient();

  const state = useQuery({
    queryKey: ["instagram-profile"],
    queryFn: () => instagramApi.getProfile(),
    retry: false,
  });

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ["instagram-profile"] });
    void queryClient.invalidateQueries({ queryKey: ["instagram-connection"] });
  }

  const sync = useMutation({
    mutationFn: () => instagramApi.syncProfile(),
    onSuccess: (profile) => {
      refresh();
      toast.success(`Profile read from @${profile.username}`, {
        description:
          profile.unavailableFields.length > 0
            ? "Some details were not available — see below."
            : "Nothing on your public page changed.",
      });
    },
    onError: (error) =>
      toast.error("Couldn't read your Instagram profile", {
        description:
          error instanceof Error
            ? error.message
            : "Nothing was changed. Please try again.",
      }),
  });

  const preference = useMutation({
    mutationFn: (next: { useBiography?: boolean; usePicture?: boolean }) =>
      instagramApi.setProfilePreferences(next),
    onSuccess: () => {
      refresh();
      toast.success("Saved", {
        description: "Your public page has been updated.",
      });
    },
    onError: (error) =>
      toast.error("Couldn't change that setting", {
        description:
          error instanceof Error ? error.message : "Nothing was changed.",
      }),
  });

  if (state.isPending) {
    return <Skeleton className="mt-4 h-40 w-full" />;
  }

  if (state.isError || !state.data) {
    return (
      <Card padding="lg" className="mt-4">
        <p className="flex items-center gap-2 text-sm font-medium">
          <CircleAlert className="h-4 w-4 text-danger" aria-hidden="true" />
          We couldn&rsquo;t load your Instagram profile
        </p>
        <p className="mt-2 text-sm leading-relaxed text-neutral-600">
          {state.error instanceof Error
            ? state.error.message
            : "Please try again in a moment."}
        </p>
        <Button size="sm" className="mt-4" onClick={() => void state.refetch()}>
          Try again
        </Button>
      </Card>
    );
  }

  const { connection, profile } = state.data;
  const connected = connection.status === "CONNECTED";

  return (
    <Card padding="lg" className="mt-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-medium">
            <InstagramGlyph className="h-4 w-4" />
            Your Instagram profile
          </h2>
          <p className="mt-1.5 max-w-prose text-xs leading-relaxed text-neutral-500">
            Imported from Instagram and kept separate from the shop name, bio
            and logo you wrote yourself. Choose below what appears on your
            public page.
          </p>
        </div>
        {connected ? (
          <Button
            size="sm"
            variant="outline"
            loading={sync.isPending}
            loadingLabel="Reading"
            onClick={() => sync.mutate()}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {profile ? "Read it again" : "Bring my profile in"}
          </Button>
        ) : null}
      </div>

      {!connected ? (
        <p className="mt-4 text-xs leading-relaxed text-neutral-500">
          {connection.status === "EXPIRED" || connection.status === "ERROR"
            ? (connection.message ??
              "Reconnect Instagram to read your profile again.")
            : "Connect Instagram first, and your profile comes across with your posts."}
          {profile ? (
            <>
              {" "}
              What was imported on {formatRelative(profile.syncedAt)} is still
              below, and your choices still apply.
            </>
          ) : null}
        </p>
      ) : null}

      {profile ? (
        <>
          <Separator className="my-5" />

          {/* Preview ------------------------------------------------ */}
          <div className="flex items-start gap-4">
            {profile.pictureUrl ? (
              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full bg-neutral-100">
                <Image
                  src={profile.pictureUrl}
                  alt=""
                  fill
                  sizes="64px"
                  className="object-cover"
                />
              </div>
            ) : (
              <div className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-neutral-100 text-[0.625rem] leading-tight text-neutral-500">
                No photo
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-medium">@{profile.username}</p>
              {profile.name ? (
                <p className="text-xs text-neutral-500">{profile.name}</p>
              ) : null}
              <p className="mt-2 max-w-prose whitespace-pre-line text-xs leading-relaxed text-neutral-600">
                {profile.biography ?? (
                  <span className="text-neutral-400">
                    Instagram did not give us a bio for this account.
                  </span>
                )}
              </p>
              <p className="mt-2 text-[0.6875rem] text-neutral-400">
                Read {formatRelative(profile.syncedAt)}
                {profile.accountType ? ` · ${profile.accountType}` : ""}
                {profile.followersCount !== null
                  ? ` · ${profile.followersCount.toLocaleString()} followers`
                  : ""}
              </p>
            </div>
          </div>

          {/* What Instagram withheld -------------------------------- */}
          {profile.unavailableFields.length > 0 ? (
            <Card
              padding="md"
              className="mt-4 border-warning/40 bg-warning-soft"
            >
              <p className="flex items-start gap-2 text-xs leading-relaxed">
                <CircleAlert
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning"
                  aria-hidden="true"
                />
                <span>
                  Instagram did not return{" "}
                  {profile.unavailableFields.map(fieldLabel).join(", ")}. This
                  is not a fault on your side — Instagram does not make every
                  profile detail available to apps like this one. Those settings
                  stay switched off.
                </span>
              </p>
            </Card>
          ) : null}

          {/* Opt-in -------------------------------------------------- */}
          <Separator className="my-5" />
          <div className="grid gap-4">
            <SwitchRow
              label="Show my Instagram bio"
              description={
                profile.biography
                  ? "Replaces your shop bio on your public page. Your own bio is kept and comes back if you turn this off."
                  : "Unavailable — Instagram did not give us a bio for this account."
              }
              checked={profile.useBiography}
              disabled={!profile.biography || preference.isPending}
              onCheckedChange={(useBiography) =>
                preference.mutate({ useBiography })
              }
            />
            <SwitchRow
              label="Show my Instagram photo"
              description={
                profile.pictureUrl
                  ? "Used in place of your shop logo on your public page. Your logo is kept and comes back if you turn this off."
                  : "Unavailable — Instagram did not give us a profile photo for this account."
              }
              checked={profile.usePicture}
              disabled={!profile.pictureUrl || preference.isPending}
              onCheckedChange={(usePicture) =>
                preference.mutate({ usePicture })
              }
            />
          </div>

          {profile.useBiography || profile.usePicture ? (
            <Badge variant="neutral" size="sm" className="mt-4">
              Showing on your public page
            </Badge>
          ) : null}
        </>
      ) : connected ? (
        <p className="mt-4 text-xs leading-relaxed text-neutral-500">
          Nothing imported yet. Reading your profile changes nothing a customer
          sees until you choose to show it.
        </p>
      ) : null}
    </Card>
  );
}

/** Meta's field names, in words a seller would use. */
function fieldLabel(field: string) {
  switch (field) {
    case "biography":
      return "your bio";
    case "profile_picture_url":
      return "your profile photo";
    case "name":
      return "your display name";
    case "followers_count":
      return "your follower count";
    case "follows_count":
      return "who you follow";
    case "media_count":
      return "your post count";
    case "account_type":
      return "your account type";
    default:
      return field;
  }
}
