import type { PublicStore, StoreCard } from "@marketplace/types";
import { pkr } from "../format";
import { placeholderCover, placeholderStoreLogo } from "./images";

type SeedStore = {
  id: string;
  name: string;
  username: string;
  bio: string;
  instagramUsername: string;
  city: string;
  theme: PublicStore["appearance"]["theme"];
  primaryColor: string;
  secondaryColor: string;
  font: PublicStore["appearance"]["font"];
  layout: PublicStore["appearance"]["layout"];
  productGridColumns: 2 | 3 | 4;
  contactPhone: string;
  contactEmail: string;
  createdAt: string;
  isNew?: boolean;
};

/**
 * Sample sellers. Names, cities, phone formats and delivery expectations are
 * written to match how small Pakistani Instagram businesses actually present
 * themselves.
 */
const seeds: SeedStore[] = [
  {
    id: "str_sana",
    name: "Sana Threadworks",
    username: "sanathreadworks",
    bio: "Hand-block printed lawn and cotton separates, cut and stitched in Lahore. Small batches, restocked every three weeks.",
    instagramUsername: "sanathreadworks",
    city: "Lahore",
    theme: "ARTISAN",
    primaryColor: "#8A5A3B",
    secondaryColor: "#E8DCC8",
    font: "SERIF",
    layout: "EDITORIAL",
    productGridColumns: 3,
    contactPhone: "03214567890",
    contactEmail: "orders@sanathreadworks.pk",
    createdAt: "2025-03-14T09:00:00.000Z",
  },
  {
    id: "str_karachi",
    name: "Karachi Kiln",
    username: "karachikiln",
    bio: "Stoneware mugs, planters and serving bowls thrown by hand in a Korangi studio. Every piece is food-safe and dishwasher friendly.",
    instagramUsername: "karachi.kiln",
    city: "Karachi",
    theme: "MINIMAL",
    primaryColor: "#2F3E36",
    secondaryColor: "#F2F0EA",
    font: "SANS",
    layout: "STANDARD",
    productGridColumns: 3,
    contactPhone: "03331234567",
    contactEmail: "hello@karachikiln.com",
    createdAt: "2024-11-02T09:00:00.000Z",
  },
  {
    id: "str_nur",
    name: "Nūr Silver",
    username: "nursilver",
    bio: "Sterling silver jhumkas, rings and chains. Oxidised finishes, contemporary shapes, made in Islamabad.",
    instagramUsername: "nur.silver",
    city: "Islamabad",
    theme: "VIBRANT",
    primaryColor: "#5B2BA8",
    secondaryColor: "#FFE8A3",
    font: "SANS",
    layout: "STANDARD",
    productGridColumns: 4,
    contactPhone: "03005558822",
    contactEmail: "studio@nursilver.pk",
    createdAt: "2025-06-21T09:00:00.000Z",
  },
  {
    id: "str_deskmat",
    name: "Deskmat Co.",
    username: "deskmatco",
    bio: "Keyboards, desk mats and cable gear for people who care about their setup. Ships from Rawalpindi in 48 hours.",
    instagramUsername: "deskmat.co",
    city: "Rawalpindi",
    theme: "TECH",
    primaryColor: "#111111",
    secondaryColor: "#C8F169",
    font: "MONO",
    layout: "COMPACT",
    productGridColumns: 4,
    contactPhone: "03451119900",
    contactEmail: "support@deskmat.co",
    createdAt: "2025-01-18T09:00:00.000Z",
  },
  {
    id: "str_chinar",
    name: "Chinar Woolworks",
    username: "chinarwoolworks",
    bio: "Pure wool shawls and pherans sourced from weavers in Gilgit and Hunza. Winter capsule drops every October.",
    instagramUsername: "chinarwoolworks",
    city: "Gilgit",
    theme: "ARTISAN",
    primaryColor: "#7A3B2E",
    secondaryColor: "#EFE3D4",
    font: "SERIF",
    layout: "EDITORIAL",
    productGridColumns: 3,
    contactPhone: "03129887766",
    contactEmail: "chinar.woolworks@gmail.com",
    createdAt: "2024-09-30T09:00:00.000Z",
  },
  {
    id: "str_zaiqa",
    name: "Zaiqa Pantry",
    username: "zaiqapantry",
    bio: "Single-origin Sindhi dates, cold-pressed oils and small-batch chutneys. No preservatives, ever.",
    instagramUsername: "zaiqa.pantry",
    city: "Hyderabad",
    theme: "MINIMAL",
    primaryColor: "#3F5B2B",
    secondaryColor: "#F7F4E8",
    font: "SANS",
    layout: "STANDARD",
    productGridColumns: 3,
    contactPhone: "03337742210",
    contactEmail: "orders@zaiqapantry.pk",
    createdAt: "2026-10-05T09:00:00.000Z",
    isNew: true,
  },
  {
    id: "str_bolan",
    name: "Bolan Leather",
    username: "bolanleather",
    bio: "Vegetable-tanned wallets, belts and totes. Hand-stitched in Quetta, built to outlast the decade.",
    instagramUsername: "bolan.leather",
    city: "Quetta",
    theme: "TECH",
    primaryColor: "#1C1C1C",
    secondaryColor: "#D9B382",
    font: "SANS",
    layout: "STANDARD",
    productGridColumns: 3,
    contactPhone: "03218844551",
    contactEmail: "hello@bolanleather.pk",
    createdAt: "2026-11-12T09:00:00.000Z",
    isNew: true,
  },
  {
    id: "str_meher",
    name: "Meher Stationery",
    username: "meherstationery",
    bio: "Risograph notebooks, Urdu calligraphy prints and desk accessories designed in Multan.",
    instagramUsername: "meher.stationery",
    city: "Multan",
    theme: "VIBRANT",
    primaryColor: "#C2185B",
    secondaryColor: "#FFF0F5",
    font: "SANS",
    layout: "COMPACT",
    productGridColumns: 4,
    contactPhone: "03061234789",
    contactEmail: "meher.stationery@gmail.com",
    createdAt: "2026-12-01T09:00:00.000Z",
    isNew: true,
  },
];

export const mockStoreCards: StoreCard[] = seeds.map((seed) => ({
  id: seed.id,
  name: seed.name,
  username: seed.username,
  bio: seed.bio,
  logoUrl: placeholderStoreLogo(seed.username),
  coverImageUrl: placeholderCover(seed.username),
  productCount: 0, // Filled in by the products module, which owns the catalogue.
  city: seed.city,
  isNew: seed.isNew,
}));

export const mockStores: PublicStore[] = seeds.map((seed) => ({
  id: seed.id,
  name: seed.name,
  username: seed.username,
  bio: seed.bio,
  logoUrl: placeholderStoreLogo(seed.username),
  coverImageUrl: placeholderCover(seed.username),
  instagramUsername: seed.instagramUsername,
  // No sample imported profile. Sample branding is harmless; a sample bio
  // attributed to a real seller's Instagram account is not.
  instagramProfile: null,
  appearance: {
    theme: seed.theme,
    primaryColor: seed.primaryColor,
    secondaryColor: seed.secondaryColor,
    font: seed.font,
    layout: seed.layout,
    productGridColumns: seed.productGridColumns,
  },
  policies: {
    returns:
      "Exchange or return within 7 days of delivery, provided tags are intact. Return shipping is paid by the customer unless the item arrived damaged.",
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
  contactEmail: seed.contactEmail,
  contactPhone: seed.contactPhone,
  city: seed.city,
  productCount: 0,
  categories: [],
  createdAt: seed.createdAt,
}));

export function findMockStore(username: string): PublicStore | undefined {
  return mockStores.find((store) => store.username === username);
}
