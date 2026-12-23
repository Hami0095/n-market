"use client";

import type { ProductDetail } from "@marketplace/types";
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  InstagramGlyph,
  Separator,
  Skeleton,
  Textarea,
  cn,
  toast,
} from "@marketplace/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Check,
  CircleAlert,
  ExternalLink,
  Palette,
  Plus,
  Rocket,
  Store,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AssistedSetup } from "../../components/onboarding/assisted-setup";
import { productsApi, sellerApi, storefrontApi } from "../../lib/api";
import { config } from "../../lib/config";

/**
 * Seller onboarding.
 *
 * Four steps — business, brand, products, launch — and a seller can leave at
 * any point and come back: every answer is saved to the server as they go, and
 * the step they reached is restored on their next visit.
 *
 * Nothing optional blocks progress. Instagram, a logo, a description and a
 * category can all be skipped; the only real requirements for publishing are
 * a name, a handle and one product, and the server says so in its own words
 * rather than this page guessing.
 */

const STEPS = [
  { key: "BUSINESS", label: "Your business" },
  { key: "BRAND", label: "Your look" },
  { key: "CATALOGUE", label: "Your products" },
  { key: "REVIEW", label: "Launch" },
] as const;

type StepKey = (typeof STEPS)[number]["key"];

/** The server also knows COMPLETE, which this wizard only ever writes. */
type SavedStep = StepKey | "COMPLETE";

function isConflict(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    (error as { status: unknown }).status === 409
  );
}

export default function OnboardingPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [step, setStep] = useState<StepKey>("BUSINESS");
  const [restored, setRestored] = useState(false);

  const onboarding = useQuery({
    queryKey: ["onboarding"],
    queryFn: () => storefrontApi.getOnboarding(),
    retry: false,
  });

  // Resume where the seller left off, once.
  useEffect(() => {
    if (restored || !onboarding.data) return;
    const saved = onboarding.data.step;
    if (saved !== "COMPLETE") setStep(saved);
    setRestored(true);
  }, [onboarding.data, restored]);

  const [business, setBusiness] = useState({
    storeName: "",
    username: "",
    instagramUsername: "",
    description: "",
    contactEmail: "",
    contactPhone: "",
  });

  // Seed the form from whatever was saved before, once.
  const [seeded, setSeeded] = useState(false);
  useEffect(() => {
    if (seeded || !onboarding.data) return;
    const saved = onboarding.data.business;
    setBusiness((current) => ({
      storeName: saved.storeName ?? current.storeName,
      username: saved.username ?? current.username,
      instagramUsername: saved.instagramUsername ?? current.instagramUsername,
      description: saved.description ?? current.description,
      contactEmail: saved.contactEmail ?? current.contactEmail,
      contactPhone: saved.contactPhone ?? current.contactPhone,
    }));
    setSeeded(true);
  }, [onboarding.data, seeded]);

  const hasStore = (onboarding.data?.storeId ?? null) !== null;

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: ["onboarding"] });
    void queryClient.invalidateQueries({ queryKey: ["seller-store"] });
  }

  /** Autosave. Best effort: a failed save must not trap the seller on a step. */
  const autosave = useMutation({
    mutationFn: (next: SavedStep) =>
      storefrontApi.saveOnboarding({
        step: next,
        business: {
          storeName: business.storeName || undefined,
          username: business.username || undefined,
          instagramUsername: business.instagramUsername || null,
          description: business.description || null,
          contactEmail: business.contactEmail || null,
          contactPhone: business.contactPhone || null,
        },
      }),
    onSuccess: () => invalidate(),
  });

  const createStore = useMutation({
    mutationFn: () =>
      sellerApi.createStore({
        name: business.storeName,
        username: business.username,
        bio: business.description || null,
      }),
    onSuccess: () => {
      void autosave.mutateAsync("BRAND").catch(() => undefined);
      setStep("BRAND");
    },
    onError: (error) => {
      // The store already exists from an earlier attempt — carry on.
      if (isConflict(error)) {
        void autosave.mutateAsync("BRAND").catch(() => undefined);
        setStep("BRAND");
        return;
      }
      toast.error("Couldn't save your store", {
        description:
          error instanceof Error
            ? error.message
            : "Nothing was created. Please try again.",
      });
    },
  });

  function goTo(next: StepKey) {
    setStep(next);
    void autosave.mutateAsync(next).catch(() => undefined);
  }

  const stepIndex = STEPS.findIndex((entry) => entry.key === step);

  return (
    <div className="mx-auto min-h-dvh max-w-2xl px-5 py-12 sm:px-8 sm:py-16">
      <header>
        <span className="grid h-10 w-10 place-items-center rounded-md bg-lime text-ink">
          <Store className="h-5 w-5" aria-hidden="true" />
        </span>
        <h1 className="mt-5 text-headline font-medium tracking-tight">
          Set up your store
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-neutral-500">
          Four short steps. Everything is saved as you go, so you can stop and
          come back whenever you like.
        </p>
      </header>

      {/* Progress -------------------------------------------------- */}
      <ol className="mt-8 flex items-center gap-2" aria-label="Progress">
        {STEPS.map((entry, index) => (
          <li key={entry.key} className="flex flex-1 items-center gap-2">
            <span
              className={cn(
                "grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 text-[0.625rem] font-medium",
                index < stepIndex
                  ? "border-ink bg-ink text-canvas"
                  : index === stepIndex
                    ? "border-ink text-ink"
                    : "border-neutral-300 text-neutral-400",
              )}
            >
              {index < stepIndex ? (
                <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
              ) : (
                index + 1
              )}
            </span>
            <span
              className={cn(
                "hidden text-xs font-medium sm:block",
                index <= stepIndex ? "text-ink" : "text-neutral-400",
              )}
            >
              {entry.label}
            </span>
            {index < STEPS.length - 1 ? (
              <span aria-hidden="true" className="h-px flex-1 bg-neutral-200" />
            ) : null}
          </li>
        ))}
      </ol>

      {onboarding.isPending ? (
        <Skeleton className="mt-8 h-64 w-full" />
      ) : (
        <>
          {step === "BUSINESS" ? (
            <>
              <Card padding="lg" className="mt-8">
                <h2 className="text-sm font-medium">Your business</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-neutral-500">
                  Only a name and a handle are required. The rest helps
                  customers find and trust you, and you can add it later.
                </p>
                <Separator className="my-5" />

                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (hasStore) {
                      goTo("BRAND");
                      return;
                    }
                    createStore.mutate();
                  }}
                  className="grid gap-4"
                >
                  <Field
                    label="Store name"
                    hint="What customers will see. Your brand name, usually."
                  >
                    {(props) => (
                      <Input
                        {...props}
                        value={business.storeName}
                        onChange={(event) =>
                          setBusiness((current) => ({
                            ...current,
                            storeName: event.target.value,
                          }))
                        }
                        placeholder="Sana Threadworks"
                        autoFocus
                      />
                    )}
                  </Field>

                  <Field
                    label="Store handle"
                    hint={`Your storefront will be at ${config.marketplaceUrl.replace(/^https?:\/\//, "")}/creator/your-handle`}
                  >
                    {(props) => (
                      <Input
                        {...props}
                        value={business.username}
                        onChange={(event) =>
                          setBusiness((current) => ({
                            ...current,
                            username: event.target.value,
                          }))
                        }
                        placeholder="sanathreadworks"
                        leading={<span className="text-sm">@</span>}
                        className="lowercase"
                        disabled={hasStore}
                      />
                    )}
                  </Field>

                  <Field
                    label="Instagram username"
                    hint="Just your handle. Connecting the account itself comes later — you can sell without it."
                  >
                    {(props) => (
                      <Input
                        {...props}
                        value={business.instagramUsername}
                        onChange={(event) =>
                          setBusiness((current) => ({
                            ...current,
                            instagramUsername: event.target.value,
                          }))
                        }
                        placeholder="@yourusername"
                        leading={<InstagramGlyph className="h-4 w-4" />}
                      />
                    )}
                  </Field>

                  <Field label="What you sell" optional>
                    {(props) => (
                      <Textarea
                        {...props}
                        rows={3}
                        value={business.description}
                        onChange={(event) =>
                          setBusiness((current) => ({
                            ...current,
                            description: event.target.value,
                          }))
                        }
                        placeholder="Hand-block printed lawn and cotton separates, made in Lahore."
                      />
                    )}
                  </Field>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Contact email" hint="Shown to customers on your storefront.">
                      {(props) => (
                        <Input
                          {...props}
                          type="email"
                          value={business.contactEmail}
                          onChange={(event) =>
                            setBusiness((current) => ({
                              ...current,
                              contactEmail: event.target.value,
                            }))
                          }
                          placeholder="you@example.com"
                        />
                      )}
                    </Field>
                    <Field label="Contact phone" hint="Shown to customers on your storefront.">
                      {(props) => (
                        <Input
                          {...props}
                          inputMode="tel"
                          value={business.contactPhone}
                          onChange={(event) =>
                            setBusiness((current) => ({
                              ...current,
                              contactPhone: event.target.value,
                            }))
                          }
                          placeholder="03xx xxxxxxx"
                        />
                      )}
                    </Field>
                  </div>

                  <div className="pt-1">
                    <Button
                      type="submit"
                      size="lg"
                      loading={createStore.isPending}
                      loadingLabel="Creating your store"
                      disabled={
                        business.storeName.trim().length < 2 ||
                        business.username.trim().length < 3
                      }
                    >
                      Continue
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </form>
              </Card>

              <div className="mt-5">
                <AssistedSetup />
              </div>
            </>
          ) : null}

          {step === "BRAND" ? (
            <Card padding="lg" className="mt-8">
              <div className="flex items-start gap-3.5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-neutral-100 text-neutral-600">
                  <Palette className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    Choose how your store looks
                    <Badge variant="neutral" size="sm">
                      Optional
                    </Badge>
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-neutral-600">
                    Pick one of five themes, set your colours and arrange your
                    homepage in the brand studio, with a live preview beside
                    you. Your store already has a sensible default, so you can
                    skip this and come back to it.
                  </p>
                </div>
              </div>

              <Separator className="my-5" />

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" asChild>
                  <Link href="/settings/brand">
                    Open the brand studio
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button onClick={() => goTo("CATALOGUE")}>
                  Continue
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button variant="ghost" onClick={() => goTo("BUSINESS")}>
                  Back
                </Button>
              </div>
            </Card>
          ) : null}

          {step === "CATALOGUE" ? (
            <CatalogueStep
              onBack={() => goTo("BRAND")}
              onContinue={() => goTo("REVIEW")}
            />
          ) : null}

          {step === "REVIEW" ? (
            <ReviewStep
              blockers={onboarding.data?.publishBlockers ?? []}
              onBack={() => goTo("CATALOGUE")}
              onDone={() => {
                void autosave.mutateAsync("COMPLETE").catch(() => undefined);
                router.push("/");
              }}
            />
          ) : null}
        </>
      )}
    </div>
  );
}

/**
 * Products.
 *
 * Deliberately sends the seller to the existing product editor rather than
 * duplicating it here: that form already handles images, variants, per-variant
 * price and stock, and categories.
 */
function CatalogueStep({
  onBack,
  onContinue,
}: {
  onBack: () => void;
  onContinue: () => void;
}) {
  const products = useQuery({
    queryKey: ["seller-products", "onboarding"],
    queryFn: () => productsApi.listMyProducts({}),
  });

  const count = products.data?.length ?? 0;
  const published = (products.data ?? []).filter(
    (product: ProductDetail) => product.status === "PUBLISHED",
  ).length;

  return (
    <Card padding="lg" className="mt-8">
      <h2 className="text-sm font-medium">Add your products</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-neutral-600">
        Add each product with its photos, and a price and stock count for every
        size or colour you sell. One published product is all you need to go
        live.
      </p>

      <Separator className="my-5" />

      {products.isPending ? (
        <Skeleton className="h-6 w-40" />
      ) : (
        <p className="text-sm">
          <span className="font-medium">{count}</span>{" "}
          {count === 1 ? "product" : "products"} so far
          {count > 0 ? (
            <span className="text-neutral-500">
              {" "}
              · {published} published, {count - published} draft
            </span>
          ) : null}
        </p>
      )}

      <div className="mt-5 flex flex-wrap gap-2">
        <Button asChild>
          <Link href="/products/new">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add a product
          </Link>
        </Button>
        <Button variant="outline" onClick={onContinue}>
          Continue
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
        <Button variant="ghost" onClick={onBack}>
          Back
        </Button>
      </div>
    </Card>
  );
}

/** Review and launch. The blockers come from the server, not from this page. */
function ReviewStep({
  blockers,
  onBack,
  onDone,
}: {
  blockers: string[];
  onBack: () => void;
  onDone: () => void;
}) {
  const ready = blockers.length === 0;

  return (
    <Card padding="lg" className="mt-8">
      <div className="flex items-start gap-3.5">
        <span
          className={cn(
            "grid h-10 w-10 shrink-0 place-items-center rounded-md",
            ready
              ? "bg-success-soft text-success"
              : "bg-neutral-100 text-neutral-500",
          )}
        >
          <Rocket className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-medium">
            {ready ? "You're ready to publish" : "Almost there"}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-neutral-600">
            {ready
              ? "Your store has everything it needs. Publishing is the last step, and it happens in the brand studio so you can see exactly what goes live."
              : "A couple of things still need doing before your store can go live:"}
          </p>
        </div>
      </div>

      {!ready ? (
        <ul className="mt-4 grid gap-2">
          {blockers.map((blocker) => (
            <li
              key={blocker}
              className="flex items-start gap-2 rounded-md bg-neutral-50 p-3 text-sm leading-relaxed text-neutral-700"
            >
              <CircleAlert
                className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400"
                aria-hidden="true"
              />
              {blocker}
            </li>
          ))}
        </ul>
      ) : null}

      <Separator className="my-5" />

      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <Link href="/settings/brand">
            Review and publish
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
        <Button variant="outline" onClick={onDone}>
          Go to your store
        </Button>
        <Button variant="ghost" onClick={onBack}>
          Back
        </Button>
      </div>
    </Card>
  );
}
