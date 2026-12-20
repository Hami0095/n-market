export default async function Section({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const title = section[0]?.toUpperCase() + section.slice(1);
  return (
    <section>
      <h1>{title}</h1>
      <div className="empty-state">
        <h2>No records yet</h2>
        <p>Platform administration tools will be added here.</p>
      </div>
    </section>
  );
}
