export type ApiHealth = { status: "ok"; service: "api"; timestamp: string };
export type Role = "CUSTOMER" | "SELLER" | "ADMIN";
export type Money = { amount: string; currency: "PKR" };
export type ContactType = "EMAIL" | "PHONE";
export type ProductSummary = {
  id: string;
  name: string;
  slug: string;
  storeName: string;
  price: Money;
};

export type StoreStatus = "ACTIVE" | "INACTIVE";
export type StoreTheme = "MINIMAL" | "CLASSIC" | "BOLD";

export type SellerStore = {
  id: string;
  name: string;
  slug: string;
  bio: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  theme: StoreTheme;
  instagramUsername: string | null;
  status: StoreStatus;
  createdAt: string;
  updatedAt: string;
};

export type PublicStorefront = Pick<
  SellerStore,
  | "name"
  | "slug"
  | "bio"
  | "logoUrl"
  | "primaryColor"
  | "secondaryColor"
  | "theme"
  | "instagramUsername"
> & { products: ProductSummary[] };

export type UserContactSummary = {
  id: string;
  type: ContactType;
  value: string;
  isPrimary: boolean;
  verifiedAt: string | null;
};

export type AddressSummary = {
  id: string;
  fullName: string | null;
  phone: string | null;
  label: string | null;
  line1: string;
  line2: string | null;
  city: string;
  province: string;
  postalCode: string;
  country: string;
  deliveryInstructions: string | null;
  isDefault: boolean;
};

export type UserSummary = {
  id: string;
  roles: Role[];
  status: "ACTIVE" | "SUSPENDED" | "CLOSED";
  firstName: string | null;
  lastName: string | null;
  profileImageUrl: string | null;
  createdAt: string;
  updatedAt: string;
  contacts: UserContactSummary[];
  addresses?: AddressSummary[];
  sellerProfile: { id: string; displayName: string } | null;
};

export type AuthResult = {
  user: UserSummary;
  delivery?: Array<{
    type: ContactType;
    status: "mock" | "not_configured";
    previewCode?: string;
  }>;
};

/* ------------------------------------------------------------------ */
/* Followers                                                           */
/* ------------------------------------------------------------------ */

/**
 * Whether the signed-in customer follows a store, and how many people do.
 *
 * `followerCount` is counted from the follow rows on every read. There is no
 * stored total to drift out of step, and nothing anywhere fabricates one — a
 * store with no followers reports zero rather than hiding the number.
 */
export type StoreFollowState = {
  following: boolean;
  followerCount: number;
};

/** One store in the customer's "following" list, newest first. */
export type FollowedStore = {
  id: string;
  name: string;
  username: string;
  logoUrl: string | null;
  bio: string | null;
  followedAt: string;
  /** How many posts of theirs are on their storefront right now. */
  visibleContentCount: number;
};

/**
 * What a seller sees about their own following.
 *
 * A count and nothing else. There is deliberately no growth chart, no
 * demographic breakdown and no per-follower list: the portal is a working
 * tool, and a seller cannot act on any of those.
 */
export type StoreAudience = {
  followerCount: number;
};

/* Commerce contracts for catalogue, storefronts, orders, Instagram and admin. */
export * from "./commerce";

export * from "./storefront";

/* Store content library and Instagram sync contracts. */
export * from "./content";
