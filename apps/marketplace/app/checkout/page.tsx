"use client";

import type { OrderTotals } from "@marketplace/types";
import {
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  RadioCard,
  RadioGroup,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Textarea,
  toast,
} from "@marketplace/ui";
import {
  PROVINCES,
  checkoutSchema,
  type CheckoutInput,
} from "@marketplace/validation/commerce";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Banknote, CreditCard, ShoppingBag } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { ordersApi, paymentsApi } from "../../lib/api";
import { formatMoney, pluralize } from "../../lib/format";
import { useCart } from "../../lib/state/cart";

/**
 * Checkout.
 *
 * Two things this page deliberately does NOT do:
 *
 * 1. It does not compute the amount the customer owes. The subtotal shown
 *    while they fill the form is indicative; `POST /checkout/quote` returns
 *    the authoritative totals, and the order is created server-side from the
 *    cart lines, not from any price the client sends.
 * 2. It does not confirm a payment. Placing an order and paying are separate
 *    steps, and the payment result is read back from our server, which
 *    verifies it with the provider.
 */
export default function CheckoutPage() {
  const router = useRouter();
  const { lines, subtotal, itemCount, storeName, clear, ready } = useCart();
  const [quote, setQuote] = useState<OrderTotals | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const form = useForm<CheckoutInput>({
    resolver: zodResolver(checkoutSchema),
    mode: "onBlur",
    defaultValues: {
      fullName: "",
      phone: "",
      email: "",
      addressLine1: "",
      addressLine2: "",
      city: "",
      province: "Sindh",
      postalCode: "",
      deliveryInstructions: "",
      paymentMethod: "COD",
    },
  });

  const city = form.watch("city");
  const paymentMethod = form.watch("paymentMethod");

  /** Asks the server to price the order. Never computed here. */
  async function refreshQuote() {
    if (!city || lines.length === 0) return;
    try {
      const totals = await ordersApi.quoteCheckout({
        lines: lines.map((line) => ({
          productId: line.productId,
          variantId: line.variantId,
          quantity: line.quantity,
        })),
        city,
        paymentMethod,
      });
      setQuote(totals);
      setSubmitError(null);
    } catch {
      // The pricing endpoint is not implemented yet. Say so plainly instead of
      // inventing a total.
      setQuote(null);
      setSubmitError(
        "We can't confirm your delivery charge and total right now, so we can't take this order yet.",
      );
    }
  }

  async function onSubmit(values: CheckoutInput) {
    setSubmitError(null);
    try {
      const order = await ordersApi.placeOrder({
        lines: lines.map((line) => ({
          productId: line.productId,
          variantId: line.variantId,
          quantity: line.quantity,
        })),
        checkout: {
          fullName: values.fullName,
          phone: values.phone,
          email: values.email || null,
          addressLine1: values.addressLine1,
          addressLine2: values.addressLine2 || null,
          city: values.city,
          province: values.province,
          postalCode: values.postalCode || null,
          deliveryInstructions: values.deliveryInstructions || null,
          paymentMethod: values.paymentMethod,
        },
      });

      if (values.paymentMethod === "ONLINE") {
        // Hand off to the provider. We do not mark this order paid — the
        // server does, after verifying with the provider directly.
        const session = await paymentsApi.startPayment({
          orderReference: order.reference,
          method: "ONLINE",
        });
        if (session.redirectUrl) {
          window.location.assign(session.redirectUrl);
          return;
        }
        setSubmitError(
          "The payment provider didn't give us somewhere to send you. Your order was not placed.",
        );
        return;
      }

      clear();
      toast.success("Order placed", { description: order.reference });
      router.push(`/account/orders/${order.reference}`);
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? `We couldn't place your order. ${error.message}`
          : "We couldn't place your order. Nothing has been charged.",
      );
    }
  }

  if (!ready) {
    return (
      <div className="page-shell py-14">
        <div className="h-8 w-44 animate-pulse rounded bg-neutral-200/70" />
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="page-shell py-14">
        <h1 className="text-headline font-medium tracking-tight">Checkout</h1>
        <EmptyState
          className="mt-8"
          icon={<ShoppingBag className="h-6 w-6" aria-hidden="true" />}
          title="There's nothing to check out"
          description="Add something to your cart first."
          action={
            <Button asChild>
              <Link href="/products">Explore products</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const displayTotals = quote;

  return (
    <div className="page-shell py-10 sm:py-14">
      <h1 className="text-headline font-medium tracking-tight">Checkout</h1>
      <p className="mt-2 text-sm text-neutral-500">
        {pluralize(itemCount, "item")} from {storeName}
      </p>

      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="mt-10 grid gap-10 lg:grid-cols-[1fr_22rem] lg:gap-14"
      >
        <div className="space-y-10">
          {/* Contact ------------------------------------------------- */}
          <section>
            <h2 className="text-title font-medium tracking-tight">
              Your details
            </h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field
                label="Full name"
                error={form.formState.errors.fullName?.message}
              >
                {(props) => (
                  <Input
                    {...props}
                    {...form.register("fullName")}
                    autoComplete="name"
                    placeholder="Ayesha Siddiqui"
                  />
                )}
              </Field>
              <Field
                label="Mobile number"
                error={form.formState.errors.phone?.message}
                hint="We share this with the seller and the courier."
              >
                {(props) => (
                  <Input
                    {...props}
                    {...form.register("phone")}
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="0321 4567890"
                  />
                )}
              </Field>
              <Field
                label="Email"
                optional
                error={form.formState.errors.email?.message}
                hint="For your receipt and order updates."
                className="sm:col-span-2"
              >
                {(props) => (
                  <Input
                    {...props}
                    {...form.register("email")}
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                  />
                )}
              </Field>
            </div>
          </section>

          {/* Delivery ------------------------------------------------ */}
          <section>
            <h2 className="text-title font-medium tracking-tight">
              Delivery address
            </h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field
                label="Address"
                error={form.formState.errors.addressLine1?.message}
                className="sm:col-span-2"
              >
                {(props) => (
                  <Input
                    {...props}
                    {...form.register("addressLine1")}
                    autoComplete="address-line1"
                    placeholder="House 42, Street 7, Phase 5"
                  />
                )}
              </Field>
              <Field
                label="Area or landmark"
                optional
                error={form.formState.errors.addressLine2?.message}
                className="sm:col-span-2"
              >
                {(props) => (
                  <Input
                    {...props}
                    {...form.register("addressLine2")}
                    autoComplete="address-line2"
                    placeholder="DHA, near Khayaban-e-Shahbaz"
                  />
                )}
              </Field>
              <Field label="City" error={form.formState.errors.city?.message}>
                {(props) => (
                  <Input
                    {...props}
                    {...form.register("city", { onBlur: refreshQuote })}
                    autoComplete="address-level2"
                    placeholder="Karachi"
                  />
                )}
              </Field>
              <Field
                label="Province"
                error={form.formState.errors.province?.message}
              >
                {(props) => (
                  <Controller
                    control={form.control}
                    name="province"
                    render={({ field }) => (
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <SelectTrigger
                          id={props.id}
                          aria-invalid={props["aria-invalid"]}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {PROVINCES.map((province) => (
                            <SelectItem key={province} value={province}>
                              {province}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                )}
              </Field>
              <Field
                label="Postal code"
                optional
                error={form.formState.errors.postalCode?.message}
              >
                {(props) => (
                  <Input
                    {...props}
                    {...form.register("postalCode")}
                    inputMode="numeric"
                    autoComplete="postal-code"
                    placeholder="75500"
                  />
                )}
              </Field>
              <Field
                label="Delivery instructions"
                optional
                error={form.formState.errors.deliveryInstructions?.message}
                className="sm:col-span-2"
              >
                {(props) => (
                  <Textarea
                    {...props}
                    {...form.register("deliveryInstructions")}
                    rows={3}
                    placeholder="Call before arriving. Gate code 1234."
                  />
                )}
              </Field>
            </div>
          </section>

          {/* Payment ------------------------------------------------- */}
          <section>
            <h2 className="text-title font-medium tracking-tight">Payment</h2>
            <Controller
              control={form.control}
              name="paymentMethod"
              render={({ field }) => (
                <RadioGroup
                  value={field.value}
                  onValueChange={(next) => {
                    field.onChange(next);
                    void refreshQuote();
                  }}
                  className="mt-5 gap-3"
                  aria-label="Payment method"
                >
                  {paymentsApi.paymentMethods.map((method) => (
                    <RadioCard
                      key={method.value}
                      value={method.value}
                      disabled={!method.enabled}
                      icon={
                        method.value === "COD" ? (
                          <Banknote className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <CreditCard className="h-4 w-4" aria-hidden="true" />
                        )
                      }
                      label={
                        method.enabled
                          ? method.label
                          : `${method.label} — not available yet`
                      }
                      description={
                        method.enabled
                          ? method.description
                          : "No payment provider is connected to this platform yet, so online payment cannot be taken."
                      }
                    />
                  ))}
                </RadioGroup>
              )}
            />
          </section>
        </div>

        {/* Summary --------------------------------------------------- */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Card variant="raised" padding="lg">
            <h2 className="text-sm font-medium">Order summary</h2>

            <ul className="mt-4 space-y-3.5">
              {lines.map((line) => (
                <li key={line.id} className="flex gap-3">
                  <div className="relative h-14 w-11 shrink-0 overflow-hidden rounded bg-neutral-100">
                    {line.imageUrl ? (
                      <Image
                        src={line.imageUrl}
                        alt=""
                        fill
                        sizes="44px"
                        className="object-cover"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1 text-xs">
                    <p className="line-clamp-2 font-medium leading-snug">
                      {line.name}
                    </p>
                    <p className="mt-0.5 text-neutral-500">
                      {line.variantName ? `${line.variantName} · ` : ""}Qty{" "}
                      {line.quantity}
                    </p>
                  </div>
                  <span className="text-xs tabular-nums">
                    {formatMoney(line.unitPrice)}
                  </span>
                </li>
              ))}
            </ul>

            <Separator className="my-4" />

            <dl className="space-y-2.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-neutral-500">Subtotal</dt>
                <dd className="tabular-nums">
                  {formatMoney(displayTotals?.subtotal ?? subtotal)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Delivery</dt>
                <dd className="tabular-nums">
                  {displayTotals ? (
                    formatMoney(displayTotals.deliveryFee)
                  ) : (
                    <span className="text-neutral-400">Enter your city</span>
                  )}
                </dd>
              </div>
              {displayTotals && Number(displayTotals.platformFee.amount) > 0 ? (
                <div className="flex justify-between">
                  <dt className="text-neutral-500">Platform fee</dt>
                  <dd className="tabular-nums">
                    {formatMoney(displayTotals.platformFee)}
                  </dd>
                </div>
              ) : null}
            </dl>

            <Separator className="my-4" />

            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium">Total</span>
              <span className="text-lg font-medium tabular-nums">
                {displayTotals ? (
                  formatMoney(displayTotals.total)
                ) : (
                  <span className="text-sm font-normal text-neutral-400">
                    Not confirmed yet
                  </span>
                )}
              </span>
            </div>

            {submitError ? (
              <p
                role="alert"
                className="mt-4 flex gap-2 rounded-md bg-danger-soft p-3 text-xs leading-relaxed text-danger"
              >
                <AlertTriangle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
                {submitError}
              </p>
            ) : null}

            <Button
              type="submit"
              block
              size="lg"
              className="mt-5"
              loading={form.formState.isSubmitting}
              loadingLabel="Placing your order"
            >
              Place order
            </Button>

            <p className="mt-3 text-center text-xs leading-relaxed text-neutral-500">
              We confirm your total and your payment on our own servers before
              your order reaches the seller.
            </p>
          </Card>
        </aside>
      </form>
    </div>
  );
}
