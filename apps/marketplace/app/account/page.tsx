import { EmptyState } from "@marketplace/ui";
export default function Account() {
  return (
    <main className="page">
      <h1>Account</h1>
      <EmptyState
        title="Account setup"
        description="Customer registration and order history will be implemented in later modules."
      />
    </main>
  );
}
