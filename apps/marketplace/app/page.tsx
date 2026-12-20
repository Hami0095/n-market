import { Card, EmptyState, Button } from "@marketplace/ui";

export default function Home() {
  return (
    <main className="page">
      <section className="hero">
        <p>Pakistan · New season</p>
        <h1>Discover independent style.</h1>
        <p>Shop curated fashion from local and independent stores.</p>
        <Button>Explore collection</Button>
      </section>
      <section>
        <h2>Discover</h2>
        <div className="grid">
          {["Women", "Men", "Accessories", "New arrivals"].map((name) => (
            <Card key={name}>
              <h3>{name}</h3>
              <p>Explore the latest {name.toLowerCase()}.</p>
            </Card>
          ))}
        </div>
      </section>
      <EmptyState
        title="No recommendations yet"
        description="Personalized recommendations will appear as the catalogue grows."
      />
    </main>
  );
}
