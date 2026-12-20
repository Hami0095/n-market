"use client";

import {
  Badge,
  Button,
  Card,
  Field,
  InstagramGlyph,
  Input,
  Separator,
  Textarea,
  cn,
  toast,
} from "@marketplace/ui";
import { storeIdentitySchema } from "@marketplace/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, CircleAlert, RotateCcw, Store } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { config } from "../../lib/config";
import { instagramApi, sellerApi } from "../../lib/api";

type IdentityInput = z.infer<typeof storeIdentitySchema>;

const STEPS = ["Store details", "Connect Instagram", "Done"] as const;

/**
 * Seller onboarding.
 *
 * Instagram is mandatory, and the connection step is honest about its state:
 * it never shows a connected account that does not exist. "Connect Instagram"
 * asks the server for an authorization URL and sends the seller to Meta — the
 * flow is not simulated, and the access token never touches the browser.
 */
export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);

  const connection = useQuery({
    queryKey: ["instagram-connection"],
    queryFn: () => instagramApi.getConnection(),
    retry: false,
  });

  const form = useForm<IdentityInput>({
    resolver: zodResolver(storeIdentitySchema),
    mode: "onBlur",
    defaultValues: { name: "", username: "", bio: "" },
  });

  const createStore = useMutation({
    mutationFn: (values: IdentityInput) =>
      sellerApi.updateIdentity({
        name: values.name,
        username: values.username,
        bio: values.bio || null,
      }),
    onSuccess: () => setStep(1),
    onError: (error) =>
      toast.error("Couldn't save your store", {
        description:
          error instanceof Error
            ? error.message
            : "Nothing was created. Please try again.",
      }),
  });

  const connect = useMutation({
    mutationFn: () => instagramApi.beginConnection(),
    onSuccess: ({ authorizationUrl }) =>
      window.location.assign(authorizationUrl),
  });

  const connected = connection.data?.status === "CONNECTED";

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
          Two steps. You can change everything later in Settings.
        </p>
      </header>

      {/* Progress -------------------------------------------------- */}
      <ol className="mt-8 flex items-center gap-2" aria-label="Progress">
        {STEPS.map((label, index) => (
          <li key={label} className="flex flex-1 items-center gap-2">
            <span
              className={cn(
                "grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 text-[0.625rem] font-medium transition-colors duration-200",
                index < step
                  ? "border-ink bg-ink text-canvas"
                  : index === step
                    ? "border-ink text-ink"
                    : "border-neutral-300 text-neutral-400",
              )}
            >
              {index < step ? (
                <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
              ) : (
                index + 1
              )}
            </span>
            <span
              className={cn(
                "hidden text-xs font-medium sm:block",
                index <= step ? "text-ink" : "text-neutral-400",
              )}
            >
              {label}
            </span>
            {index < STEPS.length - 1 ? (
              <span aria-hidden="true" className="h-px flex-1 bg-neutral-200" />
            ) : null}
          </li>
        ))}
      </ol>

      <AnimatePresence mode="wait" initial={false}>
        {/* Step 1: identity --------------------------------------- */}
        {step === 0 ? (
          <motion.div
            key="identity"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            <Card padding="lg" className="mt-8">
              <h2 className="text-sm font-medium">Store details</h2>
              <Separator className="my-5" />
              <form
                onSubmit={form.handleSubmit((values) =>
                  createStore.mutateAsync(values).catch(() => undefined),
                )}
                className="grid gap-4"
              >
                <Field
                  label="Store name"
                  error={form.formState.errors.name?.message}
                  hint="What customers will see. Your brand name, usually."
                >
                  {(props) => (
                    <Input
                      {...props}
                      {...form.register("name")}
                      placeholder="Sana Threadworks"
                      autoFocus
                    />
                  )}
                </Field>

                <Field
                  label="Store handle"
                  error={form.formState.errors.username?.message}
                  hint={`Your storefront will be at ${config.marketplaceUrl.replace(/^https?:\/\//, "")}/store/your-handle`}
                >
                  {(props) => (
                    <Input
                      {...props}
                      {...form.register("username")}
                      placeholder="sanathreadworks"
                      leading={<span className="text-sm">@</span>}
                      className="lowercase"
                    />
                  )}
                </Field>

                <Field
                  label="Bio"
                  optional
                  error={form.formState.errors.bio?.message}
                  hint="A line or two about what you make."
                >
                  {(props) => (
                    <Textarea
                      {...props}
                      {...form.register("bio")}
                      rows={3}
                      placeholder="Hand-block printed lawn and cotton separates, made in Lahore."
                    />
                  )}
                </Field>

                <div className="pt-1">
                  <Button
                    type="submit"
                    size="lg"
                    loading={createStore.isPending}
                    loadingLabel="Creating your store"
                  >
                    Continue
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </form>
            </Card>
          </motion.div>
        ) : null}

        {/* Step 2: Instagram -------------------------------------- */}
        {step === 1 ? (
          <motion.div
            key="instagram"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            <Card padding="lg" className="mt-8">
              <div className="flex items-start gap-3.5">
                <span
                  className={cn(
                    "grid h-10 w-10 shrink-0 place-items-center rounded-md",
                    connected
                      ? "bg-success-soft text-success"
                      : "bg-neutral-100 text-neutral-500",
                  )}
                >
                  <InstagramGlyph className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    Connect Instagram
                    {connection.isPending ? null : (
                      <Badge
                        variant={
                          connected
                            ? "success"
                            : connection.data?.status === "ERROR" ||
                                connection.data?.status === "EXPIRED"
                              ? "danger"
                              : "neutral"
                        }
                        size="sm"
                      >
                        {connected
                          ? "Connected"
                          : connection.data?.status === "ERROR"
                            ? "Error"
                            : connection.data?.status === "EXPIRED"
                              ? "Expired"
                              : "Required"}
                      </Badge>
                    )}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-neutral-600">
                    Connecting your Instagram account is required to sell here.
                    It proves your store belongs to a real business, which is
                    what makes the marketplace worth trusting for customers.
                  </p>
                  <ul className="mt-3.5 space-y-1.5 text-xs leading-relaxed text-neutral-500">
                    <li>
                      · We read your account name and your posts, so you can
                      import them.
                    </li>
                    <li>· We never post anything on your behalf.</li>
                    <li>
                      · We never see your password — the connection goes through
                      Meta.
                    </li>
                    <li>
                      · Your access token stays on our servers and never reaches
                      your browser.
                    </li>
                  </ul>
                </div>
              </div>

              <Separator className="my-6" />

              {connected ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="flex items-center gap-2 text-sm">
                    <Check
                      className="h-4 w-4 text-success"
                      strokeWidth={3}
                      aria-hidden="true"
                    />
                    Connected as{" "}
                    <span className="font-medium">
                      @{connection.data?.username}
                    </span>
                  </p>
                  <Button size="lg" onClick={() => router.push("/")}>
                    Go to your store
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              ) : (
                <>
                  <Button
                    size="lg"
                    block
                    onClick={() => connect.mutate()}
                    loading={connect.isPending}
                    loadingLabel="Opening Instagram"
                  >
                    <InstagramGlyph className="h-4 w-4" />
                    {connection.data?.status === "EXPIRED" ||
                    connection.data?.status === "ERROR"
                      ? "Try connecting again"
                      : "Connect Instagram"}
                  </Button>

                  {connect.isError || connection.data?.status === "ERROR" ? (
                    <div
                      role="alert"
                      className="mt-4 rounded-md bg-danger-soft p-3.5 text-xs leading-relaxed text-danger"
                    >
                      <p className="flex items-center gap-2 font-medium">
                        <CircleAlert
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        We couldn&rsquo;t start the connection
                      </p>
                      <p className="mt-1.5">
                        {connect.error instanceof Error
                          ? connect.error.message
                          : "The platform's Meta integration is not configured yet, so Instagram cannot be connected. Nothing is wrong with your account."}
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-3 border-danger/40 text-danger hover:bg-danger/10"
                        onClick={() => {
                          connect.reset();
                          void connection.refetch();
                        }}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Retry
                      </Button>
                    </div>
                  ) : null}

                  <p className="mt-4 text-center text-xs text-neutral-500">
                    Your store details are saved. You can come back and finish
                    this step later, but you cannot publish until Instagram is
                    connected.
                  </p>
                </>
              )}
            </Card>

            <Button
              variant="ghost"
              size="sm"
              className="mt-4"
              onClick={() => setStep(0)}
            >
              Back to store details
            </Button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
