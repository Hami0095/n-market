import { EmptyState } from "@marketplace/ui";
export default function Cart() {
  return (
    <main className="page">
      <h1>Your cart</h1>
      <EmptyState
        title="Your cart is empty"
        description="Your saved items and multi-seller checkout will appear here."
      />
    </main>
  );
}
