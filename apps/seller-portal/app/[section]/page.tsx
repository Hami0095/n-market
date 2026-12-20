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
        <h2>No {section} yet</h2>
        <p>This seller workspace is ready for its domain module.</p>
      </div>
    </section>
  );
}
