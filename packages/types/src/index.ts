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
  coverImageUrl: string | null;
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
/* Creator profiles                                                    */
/* ------------------------------------------------------------------ */

/**
 * A seller read identity-first.
 *
 * The storefront answers "what can I buy here?"; this answers "who is this, and
 * what have they made?". Same seller, different question — which is why it is a
 * separate shape rather than more fields on the storefront.
 *
 * Every count here is counted from rows that exist. There is deliberately no
 * view count, no like count and no engagement rate: this platform does not
 * record any of those, so no field can be filled with a plausible number.
 */
export type CreatorProfile = {
  id: string;
  name: string;
  /** The public handle, and the identifier in the profile URL. */
  username: string;
  bio: string | null;
  logoUrl: string | null;
  instagramUsername: string | null;
  /** The platform's own verification of the seller, not an Instagram badge. */
  verified: boolean;
  joinedAt: string;
  followerCount: number;
  /** Posts on the profile right now — not everything ever imported. */
  postCount: number;
  /** Published products only. */
  productCount: number;
};

/** A creator in a row of other creators. */
export type CreatorSummary = {
  id: string;
  name: string;
  username: string;
  logoUrl: string | null;
  followerCount: number;
  postCount: number;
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
  coverImageUrl: string | null;
  bio: string | null;
  city: string | null;
  productCount: number;
  followedAt: string;
  /** How many posts of theirs are on their page right now. */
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
