import type { InstagramPost } from "@marketplace/types";
import { placeholderProductImage } from "./images";

/**
 * Sample importable posts, for designing the import flow locally.
 *
 * Deliberately shaped like real Instagram data: a caption and images, and
 * nothing resembling a price, a stock count or a size list — because a post
 * does not contain those.
 */
export const mockInstagramPosts: InstagramPost[] = [
  {
    id: "ig_1",
    caption:
      "New ajrak stoles are here 🤎 Hand-blocked in Bhit Shah. DM to order, limited pieces!",
    permalink: "https://instagram.com/p/sample-ajrak",
    mediaUrls: [
      placeholderProductImage("ig-ajrak-0"),
      placeholderProductImage("ig-ajrak-1"),
      placeholderProductImage("ig-ajrak-2"),
    ],
    postedAt: "2026-12-17T07:30:00.000Z",
    alreadyImported: true,
  },
  {
    id: "ig_2",
    caption: "Restocked! Cambric co-ords, sizes S to L available ✨ Swipe →",
    permalink: "https://instagram.com/p/sample-cambric",
    mediaUrls: [
      placeholderProductImage("ig-cambric-0"),
      placeholderProductImage("ig-cambric-1"),
      placeholderProductImage("ig-cambric-2"),
      placeholderProductImage("ig-cambric-3"),
    ],
    postedAt: "2026-12-18T10:15:00.000Z",
    alreadyImported: true,
  },
  {
    id: "ig_3",
    caption:
      "Behind the scenes at the workshop this morning. Block printing the spring run 🌿",
    permalink: "https://instagram.com/p/sample-bts",
    mediaUrls: [placeholderProductImage("ig-bts-0")],
    postedAt: "2026-12-16T05:00:00.000Z",
    alreadyImported: false,
  },
  {
    id: "ig_4",
    caption: "Khaddar shirts back in stock. Three colours this time 🧵",
    permalink: "https://instagram.com/p/sample-khaddar",
    mediaUrls: [
      placeholderProductImage("ig-khaddar-0"),
      placeholderProductImage("ig-khaddar-1"),
    ],
    postedAt: "2026-12-14T12:45:00.000Z",
    alreadyImported: false,
  },
  {
    id: "ig_5",
    caption: "Eid capsule preview 🤍 Which one would you pick?",
    permalink: "https://instagram.com/p/sample-eid",
    mediaUrls: [
      placeholderProductImage("ig-eid-0"),
      placeholderProductImage("ig-eid-1"),
      placeholderProductImage("ig-eid-2"),
    ],
    postedAt: "2026-12-11T09:20:00.000Z",
    alreadyImported: false,
  },
  {
    id: "ig_6",
    caption: "Thank you for 10k 🤎 Free delivery on every order this weekend.",
    permalink: "https://instagram.com/p/sample-10k",
    mediaUrls: [placeholderProductImage("ig-10k-0")],
    postedAt: "2026-12-08T16:00:00.000Z",
    alreadyImported: false,
  },
];
