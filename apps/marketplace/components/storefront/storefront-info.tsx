import { Mail, Phone, Truck } from "lucide-react";
import { formatMoney, formatPhone } from "../../lib/format";
import type { StorefrontDetails } from "../../lib/api/stores";
import { StoreHeading, StoreSurface } from "./storefront-shell";

/** Contact, delivery and policy panels, themed to the seller's storefront. */
export function StorefrontInfo({ store }: { store: StorefrontDetails }) {
  const { delivery, policies } = store;

  const policyEntries = [
    ["Returns", policies.returns],
    ["Shipping", policies.shipping],
    ["Exchanges", policies.exchange],
  ].filter(([, body]) => Boolean(body)) as Array<[string, string]>;
  const hasContact = Boolean(store.contactEmail || store.contactPhone);
  const hasDelivery = Boolean(
    delivery.flatFee ||
    delivery.freeAbove ||
    delivery.estimatedDaysMin ||
    delivery.estimatedDaysMax ||
    delivery.cities.length > 0,
  );

  return (
    <section className="grid gap-5 lg:grid-cols-2">
      {hasContact || hasDelivery ? (
        <StoreSurface className="p-5 sm:p-6">
          <StoreHeading as="h3">Contact &amp; delivery</StoreHeading>

          <ul className="mt-4 space-y-3 text-sm">
            {store.contactPhone ? (
              <li className="flex items-center gap-3">
                <Phone
                  className="h-4 w-4 shrink-0 text-[var(--store-muted)]"
                  aria-hidden="true"
                />
                <a
                  href={`tel:${store.contactPhone}`}
                  className="tabular-nums underline-offset-4 hover:underline"
                >
                  {formatPhone(store.contactPhone)}
                </a>
              </li>
            ) : null}
            {store.contactEmail ? (
              <li className="flex items-center gap-3">
                <Mail
                  className="h-4 w-4 shrink-0 text-[var(--store-muted)]"
                  aria-hidden="true"
                />
                <a
                  href={`mailto:${store.contactEmail}`}
                  className="break-all underline-offset-4 hover:underline"
                >
                  {store.contactEmail}
                </a>
              </li>
            ) : null}
            {hasDelivery ? (
              <li className="flex items-start gap-3">
                <Truck
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--store-muted)]"
                  aria-hidden="true"
                />
                <span className="leading-relaxed text-[var(--store-muted)]">
                  {delivery.flatFee
                    ? `Delivery ${formatMoney(delivery.flatFee)}`
                    : "Delivery charged at checkout"}
                  {delivery.freeAbove
                    ? `, free over ${formatMoney(delivery.freeAbove)}`
                    : ""}
                  {delivery.estimatedDaysMin && delivery.estimatedDaysMax
                    ? `. Usually arrives in ${delivery.estimatedDaysMin}–${delivery.estimatedDaysMax} working days.`
                    : "."}
                  {delivery.cities.length > 0
                    ? ` Delivers to ${delivery.cities.join(", ")}.`
                    : " Delivers nationwide."}
                </span>
              </li>
            ) : null}
          </ul>
        </StoreSurface>
      ) : null}

      {policyEntries.length > 0 ? (
        <StoreSurface className="p-5 sm:p-6">
          <StoreHeading as="h3">Store policies</StoreHeading>
          <dl className="mt-4 space-y-4 text-sm">
            {policyEntries.map(([heading, body]) => (
              <div key={heading}>
                <dt className="font-medium">{heading}</dt>
                <dd className="mt-1 leading-relaxed text-[var(--store-muted)]">
                  {body}
                </dd>
              </div>
            ))}
          </dl>
        </StoreSurface>
      ) : null}
    </section>
  );
}
