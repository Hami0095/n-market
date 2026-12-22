import Image from "next/image";
import Link from "next/link";
import { pluralize } from "../../lib/format";

/** A row of other creators. Plainly labelled, because nothing here is ranked. */
export function CreatorRail({
  creators,
  title,
}: {
  creators: Array<{
    id: string;
    name: string;
    username: string;
    logoUrl: string | null;
    postCount: number;
  }>;
  title: string;
}) {
  if (creators.length === 0) return null;

  return (
    <section aria-labelledby="creator-rail-heading">
      <h2 id="creator-rail-heading" className="text-sm font-medium">
        {title}
      </h2>
      <ul className="mt-4 flex gap-5 overflow-x-auto pb-2">
        {creators.map((creator) => (
          <li key={creator.id} className="shrink-0">
            <Link
              href={`/creator/${creator.username}`}
              className="flex w-24 flex-col items-center text-center"
            >
              <span className="relative h-16 w-16 overflow-hidden rounded-full bg-neutral-100">
                {creator.logoUrl ? (
                  <Image
                    src={creator.logoUrl}
                    alt=""
                    fill
                    sizes="64px"
                    className="object-cover"
                  />
                ) : (
                  <span className="grid h-full place-items-center text-sm font-medium">
                    {creator.name.slice(0, 2).toUpperCase()}
                  </span>
                )}
              </span>
              <span className="mt-2 line-clamp-1 text-xs font-medium">
                {creator.name}
              </span>
              <span className="text-2xs text-neutral-500">
                {pluralize(creator.postCount, "post")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
