import { EmptyState } from "@marketplace/ui";
export default function Search() {
  return (
    <main className="page">
      <h1>Search</h1>
      <input
        aria-label="Search products"
        placeholder="Search brands and products"
        style={{ width: "100%", padding: "1rem" }}
      />
      <EmptyState
        title="Start your search"
        description="Search across the shared marketplace catalogue."
      />
    </main>
  );
}
