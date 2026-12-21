"use client";

import type { StorefrontConfig } from "@marketplace/types";
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogTrigger,
  Separator,
  StorefrontDesigner,
  toast,
} from "@marketplace/ui";
import type { SectionData } from "@marketplace/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { storefrontApi } from "../../lib/api";
import type { StorefrontState } from "../../lib/api/storefront";

/**
 * Brand studio.
 *
 * The editing surface is `StorefrontDesigner`, shared with the administrator's
 * assisted-mode screen. What belongs to the seller alone is here: saving,
 * publishing and discarding.
 *
 * Everything edited is a DRAFT. Nothing reaches a customer until the seller
 * presses Publish, and whether anything is live is read back from the server
 * rather than assumed — so "Live" never means "we think we saved it".
 */
export function BrandStudio({
  state,
  data,
  storefrontUrl,
}: {
  state: StorefrontState;
  data: SectionData;
  storefrontUrl: string | null;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<StorefrontConfig>(state.draft);

  const dirty = JSON.stringify(draft) !== JSON.stringify(state.draft);
  const unpublished = state.hasUnpublishedChanges || dirty;

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: ["storefront-config"] });
  }

  const save = useMutation({
    // Theme and homepage are separate endpoints because they carry separate
    // permissions. Saving both is one action to the seller.
    mutationFn: async () => {
      await storefrontApi.saveTheme(draft.theme);
      await storefrontApi.saveHomepage(draft.homepage);
    },
    onSuccess: () => {
      invalidate();
      toast.success("Draft saved", {
        description: "Your storefront is unchanged until you publish.",
      });
    },
    onError: (error) =>
      toast.error("Couldn't save your draft", {
        description:
          error instanceof Error ? error.message : "Nothing was changed.",
      }),
  });

  const publish = useMutation({
    mutationFn: async () => {
      if (dirty) {
        await storefrontApi.saveTheme(draft.theme);
        await storefrontApi.saveHomepage(draft.homepage);
      }
      return storefrontApi.publishStorefront();
    },
    onSuccess: () => {
      invalidate();
      toast.success("Your storefront is live", {
        description: "Customers now see these changes.",
      });
    },
    onError: (error) =>
      toast.error("Couldn't publish", {
        description:
          error instanceof Error
            ? error.message
            : "Your storefront is unchanged.",
      }),
  });

  const discard = useMutation({
    mutationFn: () => storefrontApi.discardDraft(),
    onSuccess: (next) => {
      setDraft(next.draft);
      invalidate();
      toast.success("Draft discarded", {
        description: "Your draft now matches what customers see.",
      });
    },
    onError: (error) =>
      toast.error("Couldn't discard the draft", {
        description:
          error instanceof Error ? error.message : "Nothing was changed.",
      }),
  });

  return (
    <StorefrontDesigner
      config={draft}
      onChange={setDraft}
      data={data}
      actions={
        <Card padding="md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-medium">Storefront</h2>
            <Badge
              variant={
                state.published === null
                  ? "neutral"
                  : unpublished
                    ? "warning"
                    : "success"
              }
              size="sm"
            >
              {state.published === null
                ? "Not published yet"
                : unpublished
                  ? "Unpublished changes"
                  : "Live"}
            </Badge>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-neutral-500">
            {state.published === null
              ? "Nothing here is public yet. Publishing makes this layout your storefront."
              : unpublished
                ? "Customers still see the last published version. Publish when you are ready."
                : "What you see here is what customers see."}
          </p>

          <Separator className="my-4" />

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={!dirty}
              loading={save.isPending}
              loadingLabel="Saving"
              onClick={() => save.mutate()}
            >
              Save draft
            </Button>
            <Dialog>
              <DialogTrigger asChild>
                <Button size="sm">Publish</Button>
              </DialogTrigger>
              <DialogContent
                title="Publish your storefront?"
                description="This replaces what customers currently see with the layout in your draft. You can keep editing afterwards — later changes stay private until you publish again."
              >
                <div className="mt-5 flex justify-end gap-2">
                  <Button
                    size="sm"
                    loading={publish.isPending}
                    loadingLabel="Publishing"
                    onClick={() => publish.mutate()}
                  >
                    Publish
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
            {state.published !== null ? (
              <Dialog>
                <DialogTrigger asChild>
                  <Button size="sm" variant="ghost">
                    Discard draft
                  </Button>
                </DialogTrigger>
                <DialogContent
                  title="Discard your draft?"
                  description="Every unpublished change is thrown away and your draft goes back to the published version. This cannot be undone."
                >
                  <div className="mt-5 flex justify-end gap-2">
                    <Button
                      size="sm"
                      variant="danger"
                      loading={discard.isPending}
                      loadingLabel="Discarding"
                      onClick={() => discard.mutate()}
                    >
                      Discard
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            ) : null}
          </div>

          {storefrontUrl ? (
            <a
              href={storefrontUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 text-xs text-neutral-500 underline-offset-4 hover:text-ink hover:underline"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Open your public storefront
            </a>
          ) : null}
        </Card>
      }
    />
  );
}
