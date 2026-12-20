import { Card } from "@marketplace/ui";
export default function Categories() {
  return (
    <main className="page">
      <h1>Categories</h1>
      <div className="grid">
        {["Clothing", "Shoes", "Bags", "Jewellery"].map((x) => (
          <Card key={x}>
            <h2>{x}</h2>
          </Card>
        ))}
      </div>
    </main>
  );
}
