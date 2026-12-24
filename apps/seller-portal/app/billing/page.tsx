"use client";

import {
  Badge,
  Card,
  EmptyState,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  formatDate,
} from "@marketplace/ui";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Banknote, FileText, Wallet } from "lucide-react";
import { Suspense, useState } from "react";
import { PageHeading } from "../../components/layout/portal-shell";
import { billingApi } from "../../lib/api";
import type {
  CreditStanding,
  Invoice,
  InvoiceStatus,
  Payment,
  PaymentStatus,
  Standing,
} from "../../lib/api/billing";

const { formatMinor, isNonZero, isPositive } = billingApi;

export default function BillingPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8">
          <Skeleton className="h-10 w-48" />
        </div>
      }
    >
      <BillingScreen />
    </Suspense>
  );
}

function BillingScreen() {
  const [tab, setTab] = useState("statements");

  const standing = useQuery({
    queryKey: ["seller-billing", "standing"],
    queryFn: billingApi.getStanding,
    retry: false,
  });

  const profile = useQuery({
    queryKey: ["seller-billing", "profile"],
    queryFn: billingApi.getProfile,
    retry: false,
  });

  const invoices = useQuery({
    queryKey: ["seller-billing", "invoices"],
    queryFn: billingApi.listInvoices,
    retry: false,
  });

  const payments = useQuery({
    queryKey: ["seller-billing", "payments"],
    queryFn: billingApi.listPayments,
    retry: false,
  });

  return (
    <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-10">
      <PageHeading
        title="Billing"
        description="What you owe the platform, and what you have paid. A fee of PKR 1 per item is earned when you deliver an order — never before."
      />

      {standing.isError ? (
        <UnavailableNotice />
      ) : (
        <StandingPanel
          data={standing.data}
          loading={standing.isLoading}
          gracePeriodDays={profile.data?.gracePeriodDays}
        />
      )}

      <Tabs value={tab} onValueChange={setTab} className="mt-10">
        <TabsList>
          <TabsTrigger value="statements">Statements</TabsTrigger>
          <TabsTrigger value="payments">Payments</TabsTrigger>
        </TabsList>

        <TabsContent value="statements" className="mt-6">
          {invoices.isLoading ? (
            <ListSkeleton />
          ) : invoices.isError ? (
            <UnavailableNotice />
          ) : (invoices.data ?? []).length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No statements yet"
              description="Your first statement arrives after your first full week of deliveries. Each one lists every item you delivered that week."
            />
          ) : (
            <div className="space-y-3">
              {(invoices.data ?? []).map((invoice) => (
                <InvoiceCard key={invoice.number} invoice={invoice} />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="payments" className="mt-6">
          {payments.isLoading ? (
            <ListSkeleton />
          ) : payments.isError ? (
            <UnavailableNotice />
          ) : (payments.data ?? []).length === 0 ? (
            <EmptyState
              icon={<Banknote className="h-5 w-5" />}
              title="No payments recorded"
              description="When you settle a statement, it is recorded here once our team has checked that the money arrived."
            />
          ) : (
            <div className="space-y-3">
              {(payments.data ?? []).map((payment) => (
                <PaymentCard key={payment.reference} payment={payment} />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <HowItWorks />
    </div>
  );
}

/** The headline: what is owed, what is late, and how much room is left. */
function StandingPanel({
  data,
  loading,
  gracePeriodDays,
}: {
  data?: Standing;
  loading: boolean;
  gracePeriodDays?: number;
}) {
  if (loading) {
    return (
      <Card className="mt-8 p-6">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="mt-3 h-4 w-72" />
      </Card>
    );
  }
  if (!data) return null;

  const overdue = isPositive(data.overdueMinor);

  return (
    <Card className="mt-8 overflow-hidden">
      <div className="border-b border-neutral-200 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-neutral-500">
              Outstanding
            </p>
            <p className="mt-1 text-title font-medium tracking-tight tabular-nums">
              {formatMinor(data.outstandingMinor)}
            </p>
          </div>
          <StandingBadge standing={data.standing} />
        </div>

        <p className="mt-3 max-w-xl text-sm leading-relaxed text-neutral-600">
          {data.explanation}
        </p>
      </div>

      <dl className="grid grid-cols-1 divide-y divide-neutral-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <Figure
          label="Overdue"
          value={formatMinor(data.overdueMinor)}
          tone={overdue ? "danger" : "muted"}
          note={
            overdue
              ? "Past the grace period on at least one statement."
              : gracePeriodDays !== undefined
                ? `Nothing past its due date. You have ${gracePeriodDays} days after each statement is issued.`
                : "Nothing past its due date."
          }
        />
        <Figure
          label="Credit limit"
          value={
            isNonZero(data.creditLimitMinor)
              ? formatMinor(data.creditLimitMinor)
              : "No limit set"
          }
          note={
            isNonZero(data.creditLimitMinor)
              ? "The most you can owe before your shop stops taking new orders."
              : "No limit has been agreed on your account."
          }
        />
        <Figure
          label="Headroom"
          value={data.headroomMinor ? formatMinor(data.headroomMinor) : "—"}
          note={
            data.headroomMinor
              ? "What you can still accrue before reaching the limit."
              : "Shown once a credit limit is agreed."
          }
        />
      </dl>
    </Card>
  );
}

function Figure({
  label,
  value,
  note,
  tone = "default",
}: {
  label: string;
  value: string;
  note: string;
  tone?: "default" | "danger" | "muted";
}) {
  return (
    <div className="p-5">
      <dt className="text-xs uppercase tracking-wide text-neutral-500">
        {label}
      </dt>
      <dd
        className={
          tone === "danger"
            ? "mt-1 text-lg font-medium tabular-nums text-danger"
            : tone === "muted"
              ? "mt-1 text-lg font-medium tabular-nums text-neutral-700"
              : "mt-1 text-lg font-medium tabular-nums"
        }
      >
        {value}
      </dd>
      <p className="mt-1.5 text-xs leading-relaxed text-neutral-500">{note}</p>
    </div>
  );
}

function StandingBadge({ standing }: { standing: CreditStanding }) {
  const map: Record<
    CreditStanding,
    { label: string; variant: "success" | "warning" | "danger" }
  > = {
    GOOD: { label: "Up to date", variant: "success" },
    OVERDUE: { label: "Payment overdue", variant: "warning" },
    OVER_LIMIT: { label: "Over credit limit", variant: "danger" },
    SUSPENDED: { label: "Account suspended", variant: "danger" },
  };
  const { label, variant } = map[standing];
  return <Badge variant={variant}>{label}</Badge>;
}

function InvoiceCard({ invoice }: { invoice: Invoice }) {
  const carried = isNonZero(invoice.carriedForwardMinor);

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium tracking-tight">{invoice.number}</p>
            <InvoiceStatusBadge status={invoice.status} />
          </div>
          <p className="mt-1 text-sm text-neutral-500">
            Week of {formatDate(invoice.periodStart)}
            {invoice.dueAt ? ` · due ${formatDate(invoice.dueAt)}` : null}
          </p>
        </div>
        <div className="text-right">
          <p className="text-lg font-medium tabular-nums">
            {formatMinor(invoice.totalMinor, invoice.currency)}
          </p>
          <p className="text-xs text-neutral-500">
            {invoice.lines.length}{" "}
            {invoice.lines.length === 1 ? "charge" : "charges"} this week
          </p>
        </div>
      </div>

      {carried ? (
        <dl className="mt-4 space-y-1.5 border-t border-neutral-200 pt-4 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-neutral-600">This week</dt>
            <dd className="tabular-nums">
              {formatMinor(invoice.subtotalMinor, invoice.currency)}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-neutral-600">Brought forward</dt>
            <dd className="tabular-nums">
              {formatMinor(invoice.carriedForwardMinor, invoice.currency)}
            </dd>
          </div>
          <div className="flex justify-between gap-4 pt-1.5 font-medium">
            <dt>Total owed</dt>
            <dd className="tabular-nums">
              {formatMinor(invoice.totalMinor, invoice.currency)}
            </dd>
          </div>
        </dl>
      ) : null}

      {invoice.status === "VOID" && invoice.voidReason ? (
        <p className="mt-4 border-t border-neutral-200 pt-4 text-sm text-neutral-600">
          Cancelled: {invoice.voidReason}
        </p>
      ) : null}
    </Card>
  );
}

function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  const map: Record<
    InvoiceStatus,
    { label: string; variant: "neutral" | "info" | "success" | "outline" }
  > = {
    DRAFT: { label: "Draft", variant: "neutral" },
    ISSUED: { label: "Awaiting payment", variant: "info" },
    PAID: { label: "Paid", variant: "success" },
    VOID: { label: "Cancelled", variant: "outline" },
  };
  const { label, variant } = map[status];
  return (
    <Badge variant={variant} size="sm">
      {label}
    </Badge>
  );
}

function PaymentCard({ payment }: { payment: Payment }) {
  const METHODS: Record<string, string> = {
    CASH: "Cash",
    BANK_TRANSFER: "Bank transfer",
    MOBILE_WALLET: "Mobile wallet",
    WRITE_OFF: "Written off",
  };

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium tracking-tight">{payment.reference}</p>
            <PaymentStatusBadge status={payment.status} />
          </div>
          <p className="mt-1 text-sm text-neutral-500">
            {METHODS[payment.method] ?? payment.method} ·{" "}
            {formatDate(payment.receivedAt)}
            {payment.externalReference
              ? ` · ref ${payment.externalReference}`
              : null}
          </p>
        </div>
        <p className="text-lg font-medium tabular-nums">
          {formatMinor(payment.amountMinor, payment.currency)}
        </p>
      </div>

      {payment.status === "PENDING" ? (
        <p className="mt-4 border-t border-neutral-200 pt-4 text-sm text-neutral-600">
          Received and waiting to be checked. It counts against your balance
          once our team confirms the money arrived.
        </p>
      ) : null}

      {payment.status === "REJECTED" && payment.rejectionReason ? (
        <p className="mt-4 border-t border-neutral-200 pt-4 text-sm text-danger">
          Not accepted: {payment.rejectionReason}
        </p>
      ) : null}
    </Card>
  );
}

function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const map: Record<
    PaymentStatus,
    { label: string; variant: "warning" | "success" | "danger" | "outline" }
  > = {
    PENDING: { label: "Being checked", variant: "warning" },
    CONFIRMED: { label: "Confirmed", variant: "success" },
    REJECTED: { label: "Not accepted", variant: "danger" },
    REVERSED: { label: "Reversed", variant: "outline" },
  };
  const { label, variant } = map[status];
  return (
    <Badge variant={variant} size="sm">
      {label}
    </Badge>
  );
}

/**
 * Says plainly what a seller cannot do here, so nobody waits for a button that
 * is not coming. Paying online is not wired up, and this does not pretend it
 * is.
 */
function HowItWorks() {
  return (
    <section className="mt-12 rounded-lg border border-neutral-200 bg-surface/60 p-6">
      <h2 className="flex items-center gap-2 text-sm font-medium">
        <Wallet className="h-4 w-4 text-neutral-500" />
        How billing works
      </h2>
      <ul className="mt-3 space-y-2 text-sm leading-relaxed text-neutral-600">
        <li>
          You are charged <strong>PKR 1 for each item</strong> you deliver. The
          charge is earned on delivery, so an order that is cancelled or never
          delivered costs you nothing.
        </li>
        <li>
          On cash on delivery, the courier hands the buyer&apos;s money to you.
          The platform never holds it — which is why you are billed afterwards
          rather than paid a balance.
        </li>
        <li>
          A statement is issued every week for the week just ended. Anything
          unpaid is brought forward onto the next one.
        </li>
        <li>
          To settle, pay by the method agreed with our team and keep the
          reference. It appears here as <em>being checked</em> until the money
          is confirmed — you cannot mark your own statement paid, and neither
          can we without the money.
        </li>
      </ul>
    </section>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-3">
      {[0, 1, 2].map((key) => (
        <Skeleton key={key} className="h-24 w-full" />
      ))}
    </div>
  );
}

/**
 * Shown when the API cannot be reached.
 *
 * It does not show a zero. A seller told they owe nothing when the figure is
 * simply unknown would stop setting money aside.
 */
function UnavailableNotice() {
  return (
    <Card className="mt-8 flex items-start gap-3 p-6">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
      <div>
        <p className="text-sm font-medium">
          Your billing figures are not loading
        </p>
        <p className="mt-1 text-sm leading-relaxed text-neutral-600">
          We could not reach the billing service, so nothing is shown rather
          than a figure that might be wrong. Please try again shortly.
        </p>
      </div>
    </Card>
  );
}
