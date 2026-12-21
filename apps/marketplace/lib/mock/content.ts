import type { PublicContentPost } from "@marketplace/types";
import { mockProductCards } from "./products";
import { placeholderProductImage } from "./images";

/**
 * Sample storefront content, for designing the creator feed locally.
 *
 * Tagged products are drawn from the same store's own sample catalogue, so the
 * links behave the way real ones will.
 */

const CAPTIONS: Array<{ headline: string; caption: string }> = [
  {
    headline: "The ajrak edit",
    caption:
      "Hand-blocked ajrak stoles, straight from the Bhit Shah workshop. Three colourways, small batch.",
  },
  {
    headline: "Styled for winter",
    caption:
      "Layered over the cambric co-ord. One of the easiest pairings we make.",
  },
  {
    headline: "In the workshop",
    caption: "Block printing the spring run this morning.",
  },
  {
    headline: "Restocked",
    caption: "Khaddar shirts are back, in three colours this time.",
  },
];

export function mockStoreContent(username: string): PublicContentPost[] {
  const catalogue = mockProductCards.filter(
    (product) => product.store.username === username,
  );
  if (catalogue.length === 0) return [];

  return CAPTIONS.map((entry, index) => {
    const imageCount = index % 2 === 0 ? 3 : 1;
    const tagged = catalogue.slice(
      index % catalogue.length,
      (index % catalogue.length) + 2,
    );

    return {
      id: `${username}-content-${index}`,
      headline: entry.headline,
      caption: entry.caption,
      permalink: `https://instagram.com/${username}`,
      postedAt: new Date(Date.UTC(2026, 11, 18 - index * 2)).toISOString(),
      images: Array.from({ length: imageCount }, (_, imageIndex) => ({
        id: `${username}-content-${index}-${imageIndex}`,
        url: placeholderProductImage(
          `${username}-content-${index}-${imageIndex}`,
        ),
        width: 1080,
        height: 1350,
        position: imageIndex,
      })),
      productTags: tagged.map((product) => ({
        productId: product.id,
        name: product.name,
        slug: product.slug,
        imageUrl: product.imageUrl,
        price: product.price,
        purchasable: product.available,
      })),
    };
  });
}
