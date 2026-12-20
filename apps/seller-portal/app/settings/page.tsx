"use client";

import type { StoreAppearance } from "@marketplace/types";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogPresence,
  EmptyState,
  Field,
  Input,
  InstagramGlyph,
  Separator,
  Skeleton,
  SwitchRow,
  Textarea,
  cn,
  formatDate,
  toast,
} from "@marketplace/ui";
import { PROVINCES, storeIdentitySchema } from "@marketplace/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  Palette,
  Settings as SettingsIcon,
  Store,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm, type SubmitHandler } from "react-hook-form";
import type { z } from "zod";
import { PageHeading } from "../../components/layout/portal-shell";
import { AppearanceEditor } from "../../components/settings/appearance-editor";
import { StorefrontPreview } from "../../components/settings/storefront-preview";
import { config } from "../../lib/config";
import { instagramApi, sellerApi } from "../../lib/api";

type IdentityInput = z.infer<typeof storeIdentitySchema>;

/**
 * Store settings.
 *
 * Grouped into the areas a seller actually thinks in: identity, appearance,
 * Instagram, business details and publishing. Appearance sits beside a live
 * preview that updates as the seller edits, without saving or reloading.
 */
export default function SettingsPage() {
  const queryClient = useQueryClient();
  const [appearance, setAppearance] = useState<StoreAppearance | null>(null);
  const [copied, setCopied] = useState(false);
  const [publishDialog, setPublishDialog] = useState(false);

  const store = useQuery({
    queryKey: ["seller-store"],
    queryFn: () => sellerApi.getMyStore(),
    retry: false,
  });

  const connection = useQuery({
    queryKey: ["instagram-connection"],
    queryFn: () => instagramApi.getConnection(),
    retry: false,
  });

  // Seed the editable appearance once the store has loaded.
  useEffect(() => {
    if (store.data && appearance === null) {
      setAppearance(store.data.appearance);
    }
  }, [store.data, appearance]);

  const identityForm = useForm<IdentityInput>({
    resolver: zodResolver(storeIdentitySchema),
    mode: "onBlur",
    values: store.data
      ? {
          name: store.data.name,
          username: store.data.username,
          bio: store.data.bio ?? "",
        }
      : undefined,
  });

  const identityMutation = useMutation({
    mutationFn: (values: IdentityInput) =>
      sellerApi.updateIdentity({
        name: values.name,
        username: values.username,
        bio: values.bio || null,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["seller-store"], updated);
      toast.success("Store details saved");
    },
    onError: (error) =>
      toast.error("Couldn't save your store details", {
        description:
          error instanceof Error
            ? error.message
            : "Nothing was changed. Please try again.",
      }),
  });

  const appearanceMutation = useMutation({
    mutationFn: (next: StoreAppearance) => sellerApi.updateAppearance(next),
    onSuccess: (updated) => {
      queryClient.setQueryData(["seller-store"], updated);
      toast.success("Appearance saved", {
        description: "Your storefront has been updated.",
      });
    },
    onError: (error) =>
      toast.error("Couldn't save your appearance", {
        description:
          error instanceof Error
            ? error.message
            : "Your storefront is unchanged.",
      }),
  });

  const publishMutation = useMutation({
    mutationFn: (published: boolean) => sellerApi.setPublished(published),
    onSuccess: (updated) => {
      queryClient.setQueryData(["seller-store"], updated);
      setPublishDialog(false);
      toast.success(
        updated.published ? "Storefront published" : "Storefront unpublished",
      );
    },
    onError: (error) =>
      toast.error("Couldn't change publishing", {
        description:
          error instanceof Error ? error.message : "Please try again.",
      }),
  });

  const onIdentitySubmit: SubmitHandler<IdentityInput> = (values) =>
    identityMutation.mutateAsync(values).catch(() => undefined);

  async function copyLink() {
    if (!store.data) return;
    try {
      await navigator.clipboard.writeText(
        config.storefrontUrl(store.data.username),
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy the link");
    }
  }

  if (store.isPending) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="mt-8 h-96 w-full" />
      </div>
    );
  }

  if (store.isError || !store.data) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
        <EmptyState
          icon={<Store className="h-6 w-6" aria-hidden="true" />}
          title="We couldn't load your store"
          description="The seller service didn't respond. Your settings are safe — nothing has been changed."
          action={
            <Button onClick={() => store.refetch()} loading={store.isFetching}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  const data = store.data;
  const activeAppearance = appearance ?? data.appearance;
  const appearanceDirty =
    JSON.stringify(activeAppearance) !== JSON.stringify(data.appearance);

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
      <PageHeading
        title="Settings"
        description="Your store's identity, look, business details and publishing."
        actions={
          <Badge variant={data.published ? "success" : "warning"}>
            {data.published ? "Published" : "Not published"}
          </Badge>
        }
      />

      <div className="mt-9 grid gap-10 lg:grid-cols-[1fr_26rem] lg:gap-12">
        <div className="space-y-6">
          {/* Store identity -------------------------------------- */}
          <Card padding="lg">
            <SectionTitle icon={Store} title="Store identity" />
            <Separator className="my-5" />
            <form
              onSubmit={identityForm.handleSubmit(onIdentitySubmit)}
              className="grid gap-4"
            >
              <Field
                label="Store name"
                error={identityForm.formState.errors.name?.message}
              >
                {(props) => (
                  <Input {...props} {...identityForm.register("name")} />
                )}
              </Field>

              <Field
                label="Store handle"
                error={identityForm.formState.errors.username?.message}
                hint={`Your storefront lives at ${config.marketplaceUrl.replace(/^https?:\/\//, "")}/store/your-handle`}
              >
                {(props) => (
                  <Input
                    {...props}
                    {...identityForm.register("username")}
                    leading={<span className="text-sm">@</span>}
                    className="lowercase"
                  />
                )}
              </Field>

              <Field
                label="Bio"
                optional
                error={identityForm.formState.errors.bio?.message}
                hint="A sentence or two about what you make. Shown under your store name."
              >
                {(props) => (
                  <Textarea
                    {...props}
                    {...identityForm.register("bio")}
                    rows={3}
                  />
                )}
              </Field>

              <div>
                <Button
                  type="submit"
                  loading={identityMutation.isPending}
                  loadingLabel="Saving"
                  disabled={!identityForm.formState.isDirty}
                >
                  Save details
                </Button>
              </div>
            </form>

            <Separator className="my-6" />

            <div className="grid gap-4 sm:grid-cols-2">
              <ImageSetting
                label="Logo"
                current={data.logoUrl}
                hint="Square. At least 400 × 400."
              />
              <ImageSetting
                label="Cover image"
                current={data.coverImageUrl}
                hint="Wide. At least 1600 × 600."
              />
            </div>
          </Card>

          {/* Appearance ------------------------------------------ */}
          <Card padding="lg">
            <SectionTitle icon={Palette} title="Appearance" />
            <p className="mt-1.5 text-xs leading-relaxed text-neutral-500">
              Changes show in the preview immediately. Nothing is live until you
              save.
            </p>
            <Separator className="my-5" />

            <AppearanceEditor
              value={activeAppearance}
              onChange={setAppearance}
            />

            <AnimatePresence initial={false}>
              {appearanceDirty ? (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
                  className="overflow-hidden"
                >
                  <div className="flex flex-wrap items-center gap-2.5 pt-6">
                    <Button
                      loading={appearanceMutation.isPending}
                      loadingLabel="Saving"
                      onClick={() =>
                        appearanceMutation.mutate(activeAppearance)
                      }
                    >
                      Save appearance
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => setAppearance(data.appearance)}
                    >
                      Discard changes
                    </Button>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </Card>

          {/* Collapsible groups ---------------------------------- */}
          <Card padding="lg">
            <SectionTitle icon={SettingsIcon} title="More settings" />
            <Separator className="my-5" />
            <Accordion type="multiple">
              {/* Instagram */}
              <AccordionItem value="instagram">
                <AccordionTrigger>
                  <span className="flex items-center gap-2.5">
                    <InstagramGlyph className="h-4 w-4 text-neutral-400" />
                    Instagram
                  </span>
                </AccordionTrigger>
                <AccordionContent>
                  {connection.isPending ? (
                    <Skeleton className="h-10 w-full" />
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="flex items-center gap-2 text-sm font-medium text-ink">
                          {connection.data?.username
                            ? `@${connection.data.username}`
                            : "No account connected"}
                          <Badge
                            variant={
                              connection.data?.status === "CONNECTED"
                                ? "success"
                                : "neutral"
                            }
                            size="sm"
                          >
                            {connection.data?.status === "CONNECTED"
                              ? "Connected"
                              : "Not connected"}
                          </Badge>
                        </p>
                        <p className="mt-1 text-xs text-neutral-500">
                          {connection.data?.connectedAt
                            ? `Connected ${formatDate(connection.data.connectedAt)}`
                            : (connection.data?.message ??
                              "Connect to import your posts.")}
                        </p>
                      </div>
                      <Button asChild variant="outline" size="sm">
                        <Link href="/products/import">
                          {connection.data?.status === "CONNECTED"
                            ? "Manage"
                            : "Connect"}
                        </Link>
                      </Button>
                    </div>
                  )}
                </AccordionContent>
              </AccordionItem>

              {/* Business information */}
              <AccordionItem value="business">
                <AccordionTrigger>Business information</AccordionTrigger>
                <AccordionContent>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <ReadOnlyRow label="Phone" value={data.contactPhone} />
                    <ReadOnlyRow label="Email" value={data.contactEmail} />
                    <ReadOnlyRow label="City" value={data.city} />
                    <ReadOnlyRow
                      label="Province"
                      value={
                        PROVINCES.includes(
                          (data.city ?? "") as (typeof PROVINCES)[number],
                        )
                          ? data.city
                          : null
                      }
                    />
                  </div>
                  <p className="mt-4 rounded-md bg-warning-soft p-3 text-xs leading-relaxed text-warning">
                    Editing business details and delivery settings needs API
                    endpoints that are not built yet, so these are read-only for
                    now.
                  </p>
                </AccordionContent>
              </AccordionItem>

              {/* Catalogue */}
              <AccordionItem value="catalogue">
                <AccordionTrigger>Catalogue</AccordionTrigger>
                <AccordionContent>
                  <p className="leading-relaxed">
                    Your store shows{" "}
                    <span className="font-medium text-ink tabular-nums">
                      {data.categories.length}
                    </span>{" "}
                    categories, built from the categories on your products.
                  </p>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {data.categories.map((category) => (
                      <li key={category.id}>
                        <Badge variant="outline">
                          {category.name}
                          <span className="ml-1 tabular-nums opacity-60">
                            {category.productCount}
                          </span>
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </AccordionContent>
              </AccordionItem>

              {/* Policies */}
              <AccordionItem value="policies" className="border-b-0">
                <AccordionTrigger>Store policies</AccordionTrigger>
                <AccordionContent>
                  <dl className="space-y-3.5">
                    {(
                      [
                        ["Returns", data.policies.returns],
                        ["Shipping", data.policies.shipping],
                        ["Exchanges", data.policies.exchange],
                      ] as const
                    ).map(([heading, body]) => (
                      <div key={heading}>
                        <dt className="text-xs font-medium text-ink">
                          {heading}
                        </dt>
                        <dd className="mt-1 leading-relaxed text-neutral-500">
                          {body ?? "Not set."}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </Card>

          {/* Publishing ------------------------------------------ */}
          <Card padding="lg">
            <SectionTitle icon={Globe} title="Storefront publishing" />
            <Separator className="my-5" />

            <div className="flex flex-wrap items-center gap-2.5">
              <code className="flex-1 truncate rounded-md bg-neutral-100 px-3 py-2.5 font-mono text-xs">
                {config.storefrontUrl(data.username)}
              </code>
              <Button variant="outline" size="sm" onClick={copyLink}>
                {copied ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {copied ? "Copied" : "Copy"}
              </Button>
              <Button asChild variant="outline" size="sm">
                <a
                  href={config.storefrontUrl(data.username)}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  Preview
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </Button>
            </div>

            <Separator className="my-5" />

            <SwitchRow
              label={
                data.published ? "Storefront is live" : "Storefront is hidden"
              }
              description={
                data.published
                  ? "Customers can visit your store and your products appear across the marketplace."
                  : "Only you can see your store. Nothing appears on the marketplace."
              }
              checked={data.published}
              onCheckedChange={() => setPublishDialog(true)}
            />
          </Card>
        </div>

        {/* Live preview ------------------------------------------ */}
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <StorefrontPreview store={data} appearance={activeAppearance} />
        </aside>
      </div>

      {/* Publish confirmation ---------------------------------- */}
      <Dialog open={publishDialog} onOpenChange={setPublishDialog}>
        <DialogPresence open={publishDialog}>
          <DialogContent
            size="sm"
            title={
              data.published
                ? "Hide your storefront?"
                : "Publish your storefront?"
            }
            description={
              data.published
                ? "Your store and its products will stop appearing to customers. Existing orders are unaffected."
                : "Your store and its published products become visible to everyone."
            }
            footer={
              <>
                <Button variant="ghost" onClick={() => setPublishDialog(false)}>
                  Cancel
                </Button>
                <Button
                  variant={data.published ? "danger" : "primary"}
                  loading={publishMutation.isPending}
                  onClick={() => publishMutation.mutate(!data.published)}
                >
                  {data.published ? "Hide storefront" : "Publish"}
                </Button>
              </>
            }
          >
            <p className="text-sm leading-relaxed text-neutral-600">
              {data.published
                ? "You can publish again at any time, and nothing about your products changes in the meantime."
                : "You can hide it again at any time."}
            </p>
          </DialogContent>
        </DialogPresence>
      </Dialog>
    </div>
  );
}

function SectionTitle({
  icon: Icon,
  title,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
}) {
  return (
    <h2 className="flex items-center gap-2.5 text-sm font-medium">
      <Icon className="h-4 w-4 text-neutral-400" aria-hidden="true" />
      {title}
    </h2>
  );
}

function ReadOnlyRow({
  label,
  value,
}: {
  label: string;
  value: string | null;
}) {
  return (
    <div>
      <p className="text-xs font-medium text-ink">{label}</p>
      <p className="mt-1 text-sm text-neutral-500">{value ?? "Not set"}</p>
    </div>
  );
}

/**
 * Image setting.
 *
 * Shows the current image and offers a replacement. Upload is disabled while
 * image storage is unconnected, and says so rather than failing silently.
 */
function ImageSetting({
  label,
  current,
  hint,
}: {
  label: string;
  current: string | null;
  hint: string;
}) {
  return (
    <div>
      <p className="text-sm font-medium">{label}</p>
      <div
        className={cn(
          "mt-2 flex items-center gap-3 rounded-md border border-neutral-200 bg-neutral-50 p-3",
        )}
      >
        <div
          className="h-12 w-12 shrink-0 rounded-md bg-neutral-200 bg-cover bg-center"
          style={current ? { backgroundImage: `url(${current})` } : undefined}
          aria-hidden="true"
        />
        <div className="min-w-0">
          <p className="text-xs text-neutral-500">{hint}</p>
          <Button
            variant="link"
            size="sm"
            className="mt-0.5 h-auto p-0 text-xs"
            disabled
          >
            Replace
          </Button>
        </div>
      </div>
    </div>
  );
}
