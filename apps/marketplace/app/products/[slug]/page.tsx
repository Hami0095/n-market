import { EmptyState } from "@marketplace/ui";
export default async function ProductDetail() {
  return (
    <main className="page">
      <h1>Product detail</h1>
      <EmptyState
        title="Product not yet loaded"
        description="This route is ready for catalogue and variant data."
      />
    </main>
  );
}
