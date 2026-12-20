import { EmptyState } from "@marketplace/ui";
export default function Checkout() {
  return (
    <main className="page">
      <h1>Checkout</h1>
      <EmptyState
        title="Checkout unavailable"
        description="Payment and fulfilment integrations are intentionally not implemented in this foundation."
      />
    </main>
  );
}
