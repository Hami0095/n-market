"use client";

import {
  Badge,
  Button,
  Card,
  EmptyState,
  Skeleton,
  toast,
} from "@marketplace/ui";
import {
  ConnectAccountOnboarding,
  ConnectComponentsProvider,
  ConnectNotificationBanner,
} from "@stripe/react-connect-js";
// The `pure` entry point, so importing the loader does not reach for the
// browser during server rendering. The default export has a side effect that
// warns under SSR; this one does not.
import { loadConnectAndInitialize } from "@stripe/connect-js/pure";
import type { StripeConnectInstance } from "@stripe/connect-js";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, CheckCircle2, Clock } from "lucide-react";
import { useCallback, useState } from "react";
import { PageHeading } from "../../../components/layout/portal-shell";
import { ApiError, payoutsApi } from "../../../lib/api";
import { config } from "../../../lib/config";

/**
 * Where a seller sets up getting paid.
 *
 * The screen says one of three things and never guesses between them: no
 * account yet, an account that Stripe will not yet pay, or an account that is
 * ready. "Ready" is taken strictly from `payable`, which mirrors the transfers
 * capability — a seller who has filled in every form but whose capability is
 * still pending is shown as pending, because a sale now would not reach them.
 */
export default function PayoutsPage() {
  const queryClient = useQueryClient();
  const [instance, setInstance] = useState<StripeConnectInstance | null>(null);

  const status = useQuery({
    queryKey: ["payouts", "status"],
    queryFn: () => payoutsApi.getStatus(),
  });

  /**
   * Hands Stripe a way to fetch a fresh client secret.
   *
   * Stripe calls this again when a session expires mid-onboarding, so it has
   * to mint a new one rather than replay a stored value.
   */
  const fetchClientSecret = useCallback(async () => {
    const session = await payoutsApi.createSession();
    return session.clientSecret;
  }, []);

  const begin = useMutation({
    mutationFn: async () => {
      await payoutsApi.createAccount();
      if (!config.stripePublishableKey)
        throw new Error("Payouts are not configured in this app.");
      return loadConnectAndInitialize({
        publishableKey: config.stripePublishableKey,
        fetchClientSecret,
      });
    },
    onSuccess: (connect) => {
      setInstance(connect);
      void queryClient.invalidateQueries({ queryKey: ["payouts", "status"] });
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError || error instanceof Error
          ? error.message
          : "Could not start payout setup.",
      );
    },
  });

  if (status.isLoading) {
    return (
      <div className="space-y-4">
        <PageHeading title="Payouts" description="How you get paid." />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  const payable = status.data?.payable ?? false;
  const connected = status.data?.connected ?? false;

  return (
    <div className="space-y-6">
      <PageHeading
        title="Payouts"
        description="How money from your sales reaches your bank."
      />

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Banknote aria-hidden className="size-5 text-muted-foreground" />
            <div>
              <p className="font-medium">Payout account</p>
              <p className="text-sm text-muted-foreground">
                {payable
                  ? "Stripe can send your earnings to you."
                  : connected
                    ? "Stripe still needs some details before it can pay you."
                    : "Not set up yet."}
              </p>
            </div>
          </div>
          {payable ? (
            <Badge className="gap-1">
              <CheckCircle2 aria-hidden className="size-3.5" /> Ready
            </Badge>
          ) : connected ? (
            <Badge variant="warning" className="gap-1">
              <Clock aria-hidden className="size-3.5" /> In review
            </Badge>
          ) : null}
        </div>
      </Card>

      {!connected && !instance ? (
        <EmptyState
          icon={<Banknote className="h-6 w-6" aria-hidden="true" />}
          title="Set up payouts"
          description="You'll be asked for your business and bank details. Stripe handles this directly — we never see your bank details."
          action={
            <Button onClick={() => begin.mutate()} disabled={begin.isPending}>
              {begin.isPending ? "Starting…" : "Start setup"}
            </Button>
          }
        />
      ) : null}

      {instance ? (
        <ConnectComponentsProvider connectInstance={instance}>
          <div className="space-y-4">
            <ConnectNotificationBanner />
            <ConnectAccountOnboarding
              onExit={() => {
                void queryClient.invalidateQueries({
                  queryKey: ["payouts", "status"],
                });
              }}
            />
          </div>
        </ConnectComponentsProvider>
      ) : null}

      {connected && !instance ? (
        <Button
          variant="outline"
          onClick={() => begin.mutate()}
          disabled={begin.isPending}
        >
          {begin.isPending ? "Opening…" : "Continue payout setup"}
        </Button>
      ) : null}
    </div>
  );
}
