import { EmptyState } from "@marketplace/ui";
export default function Products() {
  return (
    <main className="page">
      <h1>Products</h1>
      <EmptyState
        title="Catalogue loading"
        description="Seller products will be listed here from the shared catalogue."
      />
    </main>
  );
}
