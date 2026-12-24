"use client";

import type { Charge } from "../../../../lib/api/payments";
import { Button, Card, EmptyState, Spinner } from "@marketplace/ui";
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { AlertTriangle, Lock, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { config } from "../../../../lib/config";
import { ordersApi, paymentsApi } from "../../../../lib/api";
import { formatMoney } from "../../../../lib/format";
import { useCart } from "../../../../lib/state/cart";

/**
 * Paying for a placed order.
 *
 * The order already exists and already has a price. This page cannot change
 * either, and deliberately sends no amount — the server charges what the order
 * says it costs.
 *
 * Card details are entered in Stripe's own iframe and never reach this origin.
 *
 * Nothing here decides whether the payment worked. Stripe telling the browser
 * "succeeded" means the card was accepted, not that this platform has been
 * paid: the order moves to paid only when Stripe's signed webhook reaches our
 * server. So a confirmed card shows as "confirming", and the status shown
 * afterwards is read back from the server.
 */

/** Loaded once per browser session, and only when a key is configured. */
let stripePromise: Promise<Stripe | null> | null = null;
function getStripe(): Promise<Stripe | null> | null {
  const key = config.stripePublishableKey;
  if (!key) return null;
  stripePromise ??= loadStripe(key);
  return stripePromise;
}

type Stage =
  | { name: "loading" }
  /**
   * Paying one seller at a time.
   *
   * `index` is which charge the buyer is on. Sellers are confirmed in
   * sequence rather than all at once: each charge needs its own client secret
   * and therefore its own Elements instance, and asking someone to fill in
   * two card forms side by side invites paying the wrong one.
   */
  | { name: "ready"; charges: Charge[]; index: number }
  | { name: "confirming" }
  | { name: "settled"; status: string }
  /** `paidSoFar` is how many sellers were already charged when this failed. */
  | { name: "failed"; message: string; paidSoFar?: number };

export default function PayPage() {
  const params = useParams<{ reference: string }>();
  const reference = params.reference;
  const [stage, setStage] = useState<Stage>({ name: "loading" });

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const order = await ordersApi.getOrder(reference);

        if (order.paymentStatus === "PAID") {
          if (!cancelled) setStage({ name: "settled", status: "PAID" });
          return;
        }

        const intent = await paymentsApi.startPayment(order.id);
        if (cancelled) return;

        if (!intent.charges.length) {
          setStage({
            name: "failed",
            message:
              "There is nothing left to pay on this order. Nothing has been charged.",
          });
          return;
        }

        if (
          intent.charges.some(
            (charge) => charge.clientAction.kind !== "CONFIRM",
          )
        ) {
          // A provider that wants a redirect, or nothing at all, is not
          // something this page knows how to drive. Say so rather than
          // showing an empty card form.
          setStage({
            name: "failed",
            message:
              "This payment needs a step we can't show here. Nothing has been charged.",
          });
          return;
        }

        setStage({ name: "ready", charges: intent.charges, index: 0 });
      } catch (error) {
        if (cancelled) return;
        setStage({
          name: "failed",
          message:
            error instanceof Error
              ? error.message
              : "We couldn't start this payment. Nothing has been charged.",
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [reference]);

  const stripe = useMemo(() => getStripe(), []);

  if (!stripe)
    return (
      <Shell>
        <EmptyState
          icon={<AlertTriangle className="h-5 w-5" aria-hidden="true" />}
          title="Card payment isn't set up"
          description="This site has no payment provider configured, so a card cannot be taken. Your order is saved and can still be paid cash on delivery."
          action={
            <Button asChild variant="outline">
              <Link href={`/account/orders/${reference}`}>View your order</Link>
            </Button>
          }
        />
      </Shell>
    );

  if (stage.name === "loading")
    return (
      <Shell>
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <Spinner className="h-4 w-4" aria-hidden="true" />
          Preparing a secure payment…
        </div>
      </Shell>
    );

  if (stage.name === "failed")
    return (
      <Shell>
        <EmptyState
          icon={<AlertTriangle className="h-5 w-5" aria-hidden="true" />}
          title="We couldn't take this payment"
          description={
            stage.paidSoFar
              ? `${stage.message} ${
                  stage.paidSoFar === 1
                    ? "One seller's part of this order was already paid"
                    : `${stage.paidSoFar} sellers' parts of this order were already paid`
                }, and is not affected. Your order page shows what is still owed.`
              : stage.message
          }
          action={
            <Button asChild variant="outline">
              <Link href={`/account/orders/${reference}`}>View your order</Link>
            </Button>
          }
        />
      </Shell>
    );

  if (stage.name === "confirming")
    return (
      <Shell>
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <Spinner className="h-4 w-4" aria-hidden="true" />
          Your card was accepted. Confirming with our server…
        </div>
      </Shell>
    );

  if (stage.name === "settled")
    return (
      <Shell>
        <EmptyState
          icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
          title={
            stage.status === "PAID"
              ? "Payment confirmed"
              : "Payment received, awaiting confirmation"
          }
          description={
            stage.status === "PAID"
              ? "Our server has confirmed the payment with Stripe. Your order is on its way to the seller."
              : "Your card was accepted. We're still waiting for Stripe to confirm it to our server, which can take a few moments. Your order page will show the confirmed status."
          }
          action={
            <Button asChild>
              <Link href={`/account/orders/${reference}`}>View your order</Link>
            </Button>
          }
        />
      </Shell>
    );

  const charge = stage.charges[stage.index];
  // Both guarded rather than asserted: an index past the end, or a provider
  // that changed its mind about how to confirm, should show nothing rather
  // than crash a page the buyer is mid-payment on.
  if (!charge) return null;
  const action = charge.clientAction;
  if (action.kind !== "CONFIRM") return null;

  return (
    <Shell>
      {stage.charges.length > 1 ? (
        <p className="mb-4 text-sm text-muted-foreground">
          Payment {stage.index + 1} of {stage.charges.length}
          {charge.storeName ? ` — ${charge.storeName}` : ""}
        </p>
      ) : null}
      <Elements
        // Remounts for each seller: an Elements instance is bound to the one
        // client secret it was created with.
        key={charge.paymentId}
        stripe={stripe}
        options={{
          clientSecret: action.clientSecret,
          appearance: { theme: "stripe" },
        }}
      >
        <CardForm
          reference={reference}
          total={formatCharge(charge.amount, charge.currency)}
          isLast={stage.index === stage.charges.length - 1}
          onPaid={() => {
            if (stage.index < stage.charges.length - 1) {
              setStage({ ...stage, index: stage.index + 1 });
              return false;
            }
            return true;
          }}
          paidSoFar={stage.index}
          onStage={setStage}
        />
      </Elements>
    </Shell>
  );
}

/**
 * Formats one charge's amount.
 *
 * The server sends the currency as a plain string because it reads it from
 * the order; `formatMoney` wants the narrower union the rest of the app uses,
 * so the conversion happens here, once.
 */
function formatCharge(amount: string, currency: string): string {
  return formatMoney({ amount, currency } as Parameters<typeof formatMoney>[0]);
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-lg px-4 py-10 sm:py-16">
      <h1 className="text-title font-medium tracking-tight">Payment</h1>
      <Card variant="raised" padding="lg" className="mt-6">
        {children}
      </Card>
    </main>
  );
}

function CardForm({
  reference,
  total,
  isLast,
  paidSoFar,
  onPaid,
  onStage,
}: {
  reference: string;
  total: string;
  /** True when this is the last seller still owed money on the order. */
  isLast: boolean;
  /** How many sellers were charged before this one, for honest error copy. */
  paidSoFar: number;
  /** Advances to the next seller; returns true when this was the last. */
  onPaid: () => boolean;
  onStage: (stage: Stage) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const router = useRouter();
  const { clear } = useCart();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!stripe || !elements) return;

    setSubmitting(true);
    setError(null);

    const result = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: `${window.location.origin}/account/orders/${reference}`,
      },
      // Keeps the customer here for cards; a method that genuinely needs a
      // redirect still gets one.
      redirect: "if_required",
    });

    if (result.error) {
      // Stripe's messages are customer-facing for card errors. Never claim
      // "nothing has been taken" once an earlier seller was charged — that
      // money is real and the buyer is owed the truth about it.
      const message =
        result.error.message ??
        (paidSoFar > 0
          ? "This part of your order could not be charged."
          : "Your card could not be charged. Nothing has been taken.");
      if (paidSoFar > 0) {
        onStage({ name: "failed", message, paidSoFar });
        return;
      }
      setError(message);
      setSubmitting(false);
      return;
    }

    // This seller's charge went through. If others are still owed, move on to
    // them rather than telling the buyer the order is paid.
    if (!onPaid()) {
      setSubmitting(false);
      setError(null);
      return;
    }

    // Every seller is charged. The card being accepted is still not the same
    // as this platform being paid, so ask our own server and show whatever it
    // says.
    onStage({ name: "confirming" });
    clear();

    const status = await waitForServer(reference);
    onStage({ name: "settled", status });
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
        Card details go straight to Stripe and never reach this site.
      </p>

      <div className="mt-6">
        <PaymentElement options={{ layout: "tabs" }} />
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-4 flex items-start gap-2 text-sm text-destructive"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          {error}
        </p>
      ) : null}

      <Button
        type="submit"
        className="mt-6 w-full"
        disabled={!stripe || submitting}
      >
        {submitting
          ? "Working…"
          : isLast
            ? `Pay ${total}`
            : `Pay ${total} and continue`}
      </Button>

      <p className="mt-4 text-center text-xs text-muted-foreground">
        Your order is sent to the seller once our server confirms the payment.
      </p>
    </form>
  );
}

/**
 * Asks the server for the order's payment status, briefly.
 *
 * The webhook that confirms a payment arrives independently of the browser, so
 * there is a short window where the card is accepted and the server has not
 * heard yet. This waits a few seconds rather than claiming either outcome, and
 * gives up without lying: the order page is the source of truth.
 */
async function waitForServer(reference: string): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const status = await paymentsApi.readPaymentStatus(reference);
      if (status === "PAID" || status === "FAILED") return status;
    } catch {
      // A failed read says nothing about the payment; keep waiting.
    }
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }
  return "PENDING";
}
