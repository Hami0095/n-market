import { pkr } from "@marketplace/ui";
import type { SellerStoreView } from "../api/seller";
import { placeholderCover, placeholderStoreLogo } from "./images";
import { mockSellerCategories } from "./products";

/** The signed-in seller's store, for local development. */
export const mockSellerStore: SellerStoreView = {
  id: "str_sana",
  name: "Sana Threadworks",
  username: "sanathreadworks",
  bio: "Hand-block printed lawn and cotton separates, cut and stitched in Lahore. Small batches, restocked every three weeks.",
  logoUrl: placeholderStoreLogo("sanathreadworks"),
  coverImageUrl: placeholderCover("sanathreadworks"),
  instagramUsername: "sanathreadworks",
  // No sample imported profile: a fabricated Instagram bio is the one thing
  // here a seller might put on their real storefront believing Meta sent it.
  instagramProfile: null,
  appearance: {
    theme: "ARTISAN",
    primaryColor: "#8A5A3B",
    secondaryColor: "#E8DCC8",
    font: "SERIF",
    layout: "EDITORIAL",
    productGridColumns: 3,
  },
  policies: {
    returns:
      "Exchange or return within 7 days of delivery, provided tags are intact.",
    shipping:
      "Dispatched within 2 working days. Leopards Courier nationwide, with tracking shared over WhatsApp.",
    exchange:
      "Size exchanges are free once per order, subject to availability.",
  },
  delivery: {
    flatFee: pkr(250),
    freeAbove: pkr(5000),
    estimatedDaysMin: 2,
    estimatedDaysMax: 5,
    cities: [],
  },
  contactEmail: "orders@sanathreadworks.pk",
  contactPhone: "03214567890",
  city: "Lahore",
  productCount: 6,
  categories: mockSellerCategories,
  createdAt: "2025-03-14T09:00:00.000Z",
  published: true,
  instagram: {
    status: "CONNECTED",
    username: "sanathreadworks",
    connectedAt: "2025-03-14T09:12:00.000Z",
    message: null,
  },
};
