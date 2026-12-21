"use client";

import { Badge, Card, PageTransition, Separator } from "@marketplace/ui";
import { AdminHeading } from "../../components/layout/admin-shell";
import { PageBody } from "../../components/layout/page-body";
import { config } from "../../lib/config";

/**
 * Platform configuration.
 *
 * Read-only. Commission rates, delivery fees and payment providers are
 * server-owned values with financial consequences; editing them from the
 * browser needs an endpoint that validates and audits each change, and that
 * endpoint does not exist yet. Showing the current values honestly is more
 * useful than a form that silently does nothing.
 */
export default function PlatformConfigurationPage() {
  return (
    <PageTransition>
      <PageBody>
        <AdminHeading
          title="Platform configuration"
          description="Commercial settings that apply across every store."
        />

        <Card padding="lg" className="mt-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-medium">Commission and fees</h2>
              <p className="mt-1 text-sm leading-relaxed text-neutral-500">
                Rates have not been finalised, and no endpoint exists to read or
                set them. They are deliberately not shown as numbers here —
                inventing a rate would be worse than showing none.
              </p>
            </div>
            <Badge variant="warning" size="sm">
              Not configured
            </Badge>
          </div>
        </Card>

        <Card padding="lg" className="mt-4">
          <h2 className="text-sm font-medium">Payment providers</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <Row label="Cash on delivery" value="Enabled" tone="success" />
            <Separator />
            <Row
              label="Online payment"
              value="No provider connected"
              tone="warning"
            />
          </dl>
          <p className="mt-4 text-xs leading-relaxed text-neutral-500">
            Customers cannot select online payment until a provider is
            integrated server-side and its callbacks are verified.
          </p>
        </Card>

        <Card padding="lg" className="mt-4">
          <h2 className="text-sm font-medium">Integrations</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <Row
              label="Instagram (Meta) OAuth"
              value="Not connected"
              tone="warning"
            />
            <Separator />
            <Row label="Image storage" value="Not connected" tone="warning" />
            <Separator />
            <Row label="API" value={config.apiUrl} tone="neutral" mono />
          </dl>
        </Card>

        <Card variant="dark" padding="lg" className="mt-4">
          <h2 className="text-sm font-medium text-canvas">
            Why nothing is editable here
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-canvas/70">
            Each of these values changes what sellers are paid or what customers
            are charged. They need a server endpoint that validates the change,
            writes an audit entry and applies it transactionally. Until that
            exists, this page reports the live configuration and nothing more.
          </p>
        </Card>
      </PageBody>
    </PageTransition>
  );
}

function Row({
  label,
  value,
  tone,
  mono,
}: {
  label: string;
  value: string;
  tone: "success" | "warning" | "neutral";
  mono?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <dt className="text-neutral-600">{label}</dt>
      <dd>
        {tone === "neutral" ? (
          <span className={mono ? "font-mono text-xs" : "text-sm"}>
            {value}
          </span>
        ) : (
          <Badge variant={tone} size="sm">
            {value}
          </Badge>
        )}
      </dd>
    </div>
  );
}
