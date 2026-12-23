import type { StoreContentLibrary, StoreContentPost } from "@marketplace/types";
import { placeholderProductImage } from "./images";
import { mockSellerProducts } from "./products";

/**
 * A sample content library, for designing the content screen locally.
 *
 * Shaped like real synced data: pictures and captions, posts in each of the
 * three states, and a couple of posts with nothing tagged — because that is
 * the case the screen most needs to handle well.
 */

function images(seed: string, count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: `${seed}-img-${index}`,
    url: placeholderProductImage(`${seed}-${index}`),
    width: 1080,
    height: 1350,
    position: index,
  }));
}

function tagsFor(indices: number[]) {
  return indices
    .map((index) => mockSellerProducts[index])
    .filter(
      (product): product is (typeof mockSellerProducts)[number] =>
        product !== undefined,
    )
    .map((product) => ({
      productId: product.id,
      name: product.name,
      slug: product.slug,
      imageUrl: product.images[0]?.url ?? null,
      price: product.price,
      purchasable: product.status === "PUBLISHED",
    }));
}

const posts: StoreContentPost[] = [
  {
    id: "content-1",
    source: "INSTAGRAM",
    kind: "CAROUSEL",
    status: "VISIBLE",
    sourceCaption:
      "New ajrak stoles are here 🤎 Hand-blocked in Bhit Shah. DM to order, limited pieces!",
    caption: "Hand-blocked ajrak stoles, straight from the Bhit Shah workshop.",
    headline: "The ajrak edit",
    permalink: "https://instagram.com/p/sample-ajrak",
    postedAt: "2026-12-17T07:30:00.000Z",
    position: 0,
    images: images("ajrak", 3),
    productTags: tagsFor([0, 1]),
    updatedAt: "2026-12-18T09:00:00.000Z",
  },
  {
    id: "content-2",
    source: "INSTAGRAM",
    kind: "CAROUSEL",
    status: "VISIBLE",
    sourceCaption:
      "Restocked! Cambric co-ords, sizes S to L available ✨ Swipe →",
    caption: null,
    headline: null,
    permalink: "https://instagram.com/p/sample-cambric",
    postedAt: "2026-12-18T10:15:00.000Z",
    position: 1,
    images: images("cambric", 4),
    productTags: tagsFor([2]),
    updatedAt: "2026-12-18T10:20:00.000Z",
  },
  {
    id: "content-3",
    source: "INSTAGRAM",
    kind: "IMAGE",
    status: "VISIBLE",
    sourceCaption:
      "Behind the scenes at the workshop this morning. Block printing the spring run 🌿",
    caption: null,
    headline: null,
    permalink: "https://instagram.com/p/sample-bts",
    postedAt: "2026-12-16T05:00:00.000Z",
    position: 2,
    // Deliberately untagged: visible content a customer cannot shop from.
    images: images("bts", 1),
    productTags: [],
    updatedAt: "2026-12-16T05:10:00.000Z",
  },
  {
    id: "content-4",
    source: "INSTAGRAM",
    kind: "CAROUSEL",
    status: "PENDING",
    sourceCaption: "Khaddar shirts back in stock. Three colours this time 🧵",
    caption: null,
    headline: null,
    permalink: "https://instagram.com/p/sample-khaddar",
    postedAt: "2026-12-14T12:45:00.000Z",
    position: 3,
    images: images("khaddar", 2),
    productTags: [],
    updatedAt: "2026-12-14T12:50:00.000Z",
  },
  {
    id: "content-5",
    source: "INSTAGRAM",
    kind: "CAROUSEL",
    status: "PENDING",
    sourceCaption: "Eid capsule preview 🤍 Which one would you pick?",
    caption: null,
    headline: null,
    permalink: "https://instagram.com/p/sample-eid",
    postedAt: "2026-12-11T09:20:00.000Z",
    position: 4,
    images: images("eid", 3),
    productTags: [],
    updatedAt: "2026-12-11T09:25:00.000Z",
  },
  {
    id: "content-6",
    source: "INSTAGRAM",
    kind: "IMAGE",
    status: "HIDDEN",
    sourceCaption:
      "Thank you for 10k 🤎 Free delivery on every order this weekend.",
    caption: null,
    headline: null,
    permalink: "https://instagram.com/p/sample-10k",
    postedAt: "2026-12-08T16:00:00.000Z",
    position: 5,
    images: images("10k", 1),
    productTags: [],
    updatedAt: "2026-12-09T08:00:00.000Z",
  },
];

export const mockContentLibrary: StoreContentLibrary = {
  posts,
  counts: {
    total: posts.length,
    pending: posts.filter((post) => post.status === "PENDING").length,
    visible: posts.filter((post) => post.status === "VISIBLE").length,
    hidden: posts.filter((post) => post.status === "HIDDEN").length,
    untagged: posts.filter(
      (post) => post.status === "VISIBLE" && post.productTags.length === 0,
    ).length,
  },
  lastSyncedAt: "2026-12-19T06:40:00.000Z",
};
