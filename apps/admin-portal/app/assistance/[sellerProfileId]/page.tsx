"use client";

import type { StorefrontConfig } from "@marketplace/types";
import {
  Button,
  Card,
  Separator,
  Skeleton,
  StorefrontDesigner,
  toast,
} from "@marketplace/ui";
import type { SectionData } from "@marketplace/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CircleAlert } from "lucide-react";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import { AssistedModeBanner } from "../../../components/assistance/assisted-mode-banner";
import { PageBody } from "../../../components/layout/page-body";
import { assistanceApi } from "../../../lib/api";

/**
 * Assisted mode: configuring a seller's storefront with their permission.
 *
 * Three things this screen does NOT do, by design:
 *
 *   - It does not sign in as the seller. Every request is made as the
 *     administrator, with `onBehalfOf` naming the seller, and the server checks
 *     the grant again on each one.
 *   - It does not publish. The publish endpoint does not accept `onBehalfOf`
 *     at all, so the seller always reviews and publishes their own store.
 *   - It does not hide what is happening. The banner above cannot be
 *     dismissed, and every save is written to the audit trail the seller reads.
 *
 * If the grant has expired or been withdrawn the server refuses, and this
 * screen says so plainly instead of leaving a dead editor on screen.
 */
export default function AssistedStorePage({
  params,
}: {
  params: Promise<{ sellerProfileId: string }>;
}) {
  const { sellerProfileId } = use(params);
  const queryClient = useQueryClient();

  const access = useQuery({
    queryKey: ["assisted-access", sellerProfileId],
    queryFn: () => assistanceApi.activeAccess(sellerProfileId),
    retry: false,
    // Access expires on a clock the seller set. Re-check it rather than
    // trusting a value that may have gone stale while this tab sat open.
    refetchInterval: 60_000,
  });

  const storefront = useQuery({
    queryKey: ["assisted-storefront", sellerProfileId],
    queryFn: () => assistanceApi.getStorefront(sellerProfileId),
    retry: false,
    enabled: access.data?.active === true,
  });

  const [draft, setDraft] = useState<StorefrontConfig | null>(null);
  useEffect(() => {
    if (storefront.data && draft === null) setDraft(storefront.data.draft);
  }, [storefront.data, draft]);

  const save = useMutation({
    mutationFn: async (config: StorefrontConfig) => {
      await assistanceApi.saveTheme(sellerProfileId, config.theme);
      await assistanceApi.saveHomepage(sellerProfileId, config.homepage);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["assisted-storefront", sellerProfileId],
      });
      toast.success("Saved to their draft", {
        description:
          "The seller can see this and review it. It is not public until they publish.",
      });
    },
    onError: (error) => {
      void access.refetch();
      toast.error("Couldn't save", {
        description:
          error instanceof Error
            ? error.message
            : "Nothing was changed. Your access may have expired.",
      });
    },
  });

  if (access.isPending) {
    return (
      <PageBody>
        <Skeleton className="h-32 w-full" />
      </PageBody>
    );
  }

  const grant = access.data?.grant ?? null;

  if (!access.data?.active || !grant) {
    return (
      <PageBody>
        <BackLink />
        <Card padding="lg" className="mt-6">
          <p className="flex items-center gap-2 text-sm font-medium">
            <CircleAlert className="h-4 w-4 text-danger" aria-hidden="true" />
            You do not have access to this store
          </p>
          <p className="mt-2 max-w-prose text-sm leading-relaxed text-neutral-600">
            Either the seller has not approved your request yet, or the access
            they gave you has expired or been withdrawn. Ask again from the
            queue — you cannot extend it yourself.
          </p>
          <Button size="sm" variant="outline" className="mt-4" asChild>
            <Link href="/assistance">Back to the queue</Link>
          </Button>
        </Card>
      </PageBody>
    );
  }

  return (
    <>
      <AssistedModeBanner grant={grant} />
      <PageBody>
        <BackLink />
        <h1 className="mt-3 text-title font-medium tracking-tight">
          {grant.storeName ?? grant.sellerName}
        </h1>
        <p className="mt-1.5 max-w-prose text-sm leading-relaxed text-neutral-500">
          Set up this storefront for {grant.sellerName}. Save as often as you
          like — everything goes into their draft, which only they can publish.
        </p>

        {storefront.isPending || draft === null ? (
          <Skeleton className="mt-8 h-96 w-full" />
        ) : storefront.isError ? (
          <Card padding="lg" className="mt-8">
            <p className="text-sm font-medium">
              We couldn&rsquo;t load their storefront
            </p>
            <p className="mt-2 text-sm leading-relaxed text-neutral-600">
              {storefront.error instanceof Error
                ? storefront.error.message
                : "Please try again."}
            </p>
            <Button
              size="sm"
              className="mt-4"
              onClick={() => void storefront.refetch()}
            >
              Try again
            </Button>
          </Card>
        ) : (
          <div className="mt-8">
            <StorefrontDesigner
              config={draft}
              onChange={setDraft}
              data={
                {
                  // The seller's catalogue is not readable from here: no
                  // delegated permission grants an administrator product data
                  // for preview, so sections that list products show empty.
                  products: [],
                  newArrivals: [],
                  bestSellers: [],
                  categories: [],
                  storeName: grant.storeName ?? grant.sellerName,
                  storeBio: null,
                  coverImageUrl: null,
                  productHref: () => "#",
                  categoryHref: () => "#",
                } satisfies SectionData
              }
              actions={
                <Card padding="md">
                  <h2 className="text-sm font-medium">Their draft</h2>
                  <p className="mt-2 text-xs leading-relaxed text-neutral-500">
                    Saving writes to {grant.sellerName}&rsquo;s draft and is
                    recorded under your name. Publishing is theirs to do.
                  </p>
                  <Separator className="my-4" />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      loading={save.isPending}
                      loadingLabel="Saving"
                      onClick={() => save.mutate(draft)}
                    >
                      Save to their draft
                    </Button>
                  </div>
                </Card>
              }
            />
          </div>
        )}
      </PageBody>
    </>
  );
}

function BackLink() {
  return (
    <Link
      href="/assistance"
      className="inline-flex items-center gap-1.5 text-xs text-neutral-500 underline-offset-4 hover:text-ink hover:underline"
    >
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
      Assisted setup
    </Link>
  );
}
