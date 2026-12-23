import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Badge, Button, formatDate, formatMoney } from "@marketplace/ui";
import { ArrowLeft } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { creatorsApi } from "../../../../../lib/api";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ username: string; postId: string }> };

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { username, postId } = await params;
  try {
    const post = await creatorsApi.getCreatorPost(username, postId);
    const title = post.headline ?? `A post by @${username}`;
    return {
      title,
      description: post.caption ?? undefined,
      openGraph: {
        title,
        images: post.images[0] ? [post.images[0].url] : undefined,
      },
    };
  } catch {
    return { title: "Post" };
  }
}

/**
 * One post, on its own page.
 *
 * This is why the creator grid links rather than opening a lightbox: a post
 * needs a URL the seller can send to a customer and a page a search engine can
 * read. A post the seller has since hidden is a 404 here, not an empty shell —
 * a link to something taken down should behave like a link to something that
 * is not there.
 */
export default async function CreatorPostPage({ params }: PageProps) {
  const { username, postId } = await params;

  let post;
  try {
    post = await creatorsApi.getCreatorPost(username, postId);
  } catch {
    notFound();
  }

  return (
    <div className="page-shell py-8 sm:py-12">
      <Button asChild variant="ghost" size="sm" className="-ml-3 mb-6">
        <Link href={`/creator/${username}`}>
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to @{username}
        </Link>
      </Button>

      <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
        {/* Pictures — every one, stacked. A carousel is the seller's
            sequence, and on its own page there is room to show all of it. */}
        <div className="space-y-3">
          {post.images.map((image, index) => (
            <div
              key={image.id}
              className="relative aspect-4/5 w-full overflow-hidden rounded-lg bg-neutral-100"
            >
              <Image
                src={image.url}
                alt={post.headline ?? post.caption?.slice(0, 120) ?? ""}
                fill
                priority={index === 0}
                sizes="(min-width: 1024px) 55vw, 100vw"
                className="object-cover"
              />
            </div>
          ))}
        </div>

        <div className="lg:sticky lg:top-24 lg:self-start">
          {post.headline ? (
            <h1 className="text-title font-medium tracking-tight">
              {post.headline}
            </h1>
          ) : null}

          <p className="mt-2 text-xs text-neutral-500">
            <Link href={`/creator/${username}`} className="hover:underline">
              @{username}
            </Link>{" "}
            · {formatDate(post.postedAt)}
          </p>

          {post.caption ? (
            <p className="mt-5 whitespace-pre-line text-sm leading-relaxed text-neutral-600">
              {post.caption}
            </p>
          ) : null}

          <h2 className="mt-8 text-sm font-medium">In this post</h2>
          {post.productTags.length === 0 ? (
            <p className="mt-2 text-sm text-neutral-500">
              Nothing from this post is available to buy right now.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {post.productTags.map((tag) => (
                <li key={tag.productId}>
                  <Link
                    href={`/product/${tag.slug}`}
                    className="flex items-center gap-3 rounded-md border border-neutral-200 p-2.5 transition-colors hover:border-neutral-400"
                  >
                    <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded bg-neutral-100">
                      {tag.imageUrl ? (
                        <Image
                          src={tag.imageUrl}
                          alt=""
                          fill
                          sizes="64px"
                          className="object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{tag.name}</p>
                      {tag.price ? (
                        <p className="text-sm text-neutral-500">
                          {formatMoney(tag.price)}
                        </p>
                      ) : null}
                    </div>
                    <Badge variant="neutral" size="sm">
                      View
                    </Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {post.permalink ? (
            <a
              href={post.permalink}
              target="_blank"
              rel="noreferrer noopener"
              className="mt-6 inline-block text-xs text-neutral-500 underline underline-offset-2 hover:text-neutral-700"
            >
              See the original post on Instagram
            </a>
          ) : null}
        </div>
      </div>
    </div>
  );
}
