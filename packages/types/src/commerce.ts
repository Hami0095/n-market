/**
 * Commerce contracts shared by the marketplace, seller portal and admin app.
 *
 * These describe the API surface the frontend expects. Several of the
 * endpoints behind them are not implemented in the NestJS API yet — see
 * `docs/api/frontend-endpoints.md` for the authoritative list of what exists
 * and what is still pending.
 */
import type { Money } from "./index";

/* ------------------------------------------------------------------ */
/* Catalogue                                                           */
/* ------------------------------------------------------------------ */

export type ProductStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

/** Where a product originated. Instagram imports always start as drafts. */
export type ProductSource = "MANUAL" | "INSTAGRAM_IMPORT";

export type ProductImage = {
  id: string;
  url: string;
  /** Required. Sellers are prompted for this during product creation. */
  alt: string;
  position: number;
};

export type ProductVariant = {
  id: string;
  /** e.g. "Medium / Sage". */
  name: string;
  sku: string | null;
  /** Absent when the variant inherits the product's price. */
  price: Money | null;
  /** Authoritative stock count. Never trusted from the client. */
  stockOnHand: number;
  available: boolean;
  /** Named option values, e.g. `{ Size: "M", Colour: "Sage" }`. */
  options: Record<string, string>;
};

export type ProductDetail = {
  id: string;
  slug: string;
  name: string;
  description: string;
  status: ProductStatus;
  source: ProductSource;
  price: Money;
  /** Pre-discount price, when the product is on offer. */
  compareAtPrice: Money | null;
  categoryId: string | null;
  categoryName: string | null;
  images: ProductImage[];
  variants: ProductVariant[];
  /** Sum of variant stock, or the product's own stock when it has no variants. */
  stockOnHand: number;
  available: boolean;
  store: StoreRef;
  createdAt: string;
  updatedAt: string;
};

/** Compact product shape used in grids, carousels and search results. */
export type ProductCard = {
  id: string;
  slug: string;
  name: string;
  price: Money;
  compareAtPrice: Money | null;
  imageUrl: string | null;
  imageAlt: string;
  store: StoreRef;
  categoryName: string | null;
  available: boolean;
  /** Present only where the API ranks products, e.g. trending rails. */
  badge?: "NEW" | "TRENDING" | "LOW_STOCK";
};

export type StoreRef = {
  id: string;
  name: string;
  /** The storefront's public handle, used in `/creator/[username]`. */
  username: string;
  logoUrl: string | null;
};

export type Category = {
  id: string;
  name: string;
  slug: string;
  /** Null for top-level categories. */
  parentId: string | null;
  productCount: number;
  imageUrl: string | null;
};

/* ------------------------------------------------------------------ */
/* Storefronts                                                         */
/* ------------------------------------------------------------------ */

export type StoreThemePreset = "MINIMAL" | "VIBRANT" | "ARTISAN" | "TECH";
export type StoreFontPreset = "SANS" | "SERIF" | "MONO";
export type StoreLayoutPreset = "STANDARD" | "EDITORIAL" | "COMPACT";

/** Seller-controlled presentation. Drives the storefront theme engine. */
export type StoreAppearance = {
  theme: StoreThemePreset;
  /** Hex. Validated server-side; the preview also validates before applying. */
  primaryColor: string;
  secondaryColor: string;
  font: StoreFontPreset;
  layout: StoreLayoutPreset;
  /** Products per row at the largest breakpoint. */
  productGridColumns: 2 | 3 | 4;
};

export type StorePolicies = {
  returns: string | null;
  shipping: string | null;
  exchange: string | null;
};

export type StoreDelivery = {
  /** Flat delivery fee applied at checkout. Server-authoritative. */
  flatFee: Money | null;
  /** Order subtotal above which delivery is free, if offered. */
  freeAbove: Money | null;
  estimatedDaysMin: number | null;
  estimatedDaysMax: number | null;
  /** Cities the seller delivers to; empty means nationwide. */
  cities: string[];
};

export type PublicStore = {
  id: string;
  name: string;
  username: string;
  bio: string | null;
  logoUrl: string | null;
  coverImageUrl: string | null;
  instagramUsername: string | null;
  /**
   * Imported Instagram profile information the seller chose to show. Null when
   * they imported nothing or opted into nothing. Kept as its own field so the
   * shop's own `name`, `bio` and `logoUrl` above stay unambiguous.
   */
  instagramProfile: PublicInstagramProfile | null;
  appearance: StoreAppearance;
  policies: StorePolicies;
  delivery: StoreDelivery;
  contactEmail: string | null;
  contactPhone: string | null;
  city: string | null;
  productCount: number;
  categories: Category[];
  createdAt: string;
};

/** Store summary used in discovery rails and the admin moderation queue. */
export type StoreCard = {
  id: string;
  name: string;
  username: string;
  bio: string | null;
  logoUrl: string | null;
  coverImageUrl: string | null;
  productCount: number;
  city: string | null;
  /** Set where the API marks a store as newly launched. */
  isNew?: boolean;
};

/* ------------------------------------------------------------------ */
/* Cart and checkout                                                   */
/* ------------------------------------------------------------------ */

export type CartLine = {
  /** Stable key for the product + variant pair. */
  id: string;
  productId: string;
  productSlug: string;
  variantId: string | null;
  name: string;
  variantName: string | null;
  /** Display price only. The server re-prices every line at checkout. */
  unitPrice: Money;
  quantity: number;
  imageUrl: string | null;
  imageAlt: string;
  store: StoreRef;
  /** Last known availability. Re-checked server-side before payment. */
  available: boolean;
  maxQuantity: number;
};

export type PaymentMethod = "ONLINE" | "COD";

export type OrderTotals = {
  subtotal: Money;
  deliveryFee: Money;
  /** Charged to the customer where the platform applies one. */
  platformFee: Money;
  discount: Money;
  total: Money;
};

export type CheckoutDraft = {
  fullName: string;
  phone: string;
  email: string | null;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  province: string;
  postalCode: string | null;
  deliveryInstructions: string | null;
  paymentMethod: PaymentMethod;
};

/* ------------------------------------------------------------------ */
/* Orders                                                              */
/* ------------------------------------------------------------------ */

export type OrderStatus =
  | "NEW"
  | "ACCEPTED"
  | "PROCESSING"
  | "DISPATCHED"
  | "DELIVERED"
  | "COMPLETED"
  | "CANCELLED";

export type OrderPaymentStatus =
  | "PENDING"
  | "AUTHORIZED"
  | "PAID"
  | "FAILED"
  | "REFUNDED"
  | "PARTIALLY_REFUNDED";

/**
 * A line on a placed order. These values are an immutable snapshot taken when
 * the order was created — never re-read them from the live product.
 */
export type OrderItem = {
  id: string;
  productId: string;
  productSlug: string | null;
  name: string;
  variantName: string | null;
  sku: string | null;
  unitPrice: Money;
  quantity: number;
  lineTotal: Money;
  imageUrl: string | null;
};

export type OrderTimelineEntry = {
  status: OrderStatus;
  /** Null for stages the order has not reached. */
  occurredAt: string | null;
  note: string | null;
};

export type OrderSummary = {
  id: string;
  /** Human-facing reference, e.g. "SC-10428". */
  reference: string;
  status: OrderStatus;
  paymentStatus: OrderPaymentStatus;
  paymentMethod: PaymentMethod;
  placedAt: string;
  totals: OrderTotals;
  itemCount: number;
  store: StoreRef;
  /** First item's image, for list thumbnails. */
  thumbnailUrl: string | null;
};

export type OrderDetail = OrderSummary & {
  items: OrderItem[];
  timeline: OrderTimelineEntry[];
  customer: {
    name: string;
    phone: string;
    email: string | null;
  };
  delivery: {
    addressLine1: string;
    addressLine2: string | null;
    city: string;
    province: string;
    postalCode: string | null;
    instructions: string | null;
    trackingNumber: string | null;
    courier: string | null;
  };
  cancellation: {
    reason: string;
    cancelledAt: string;
    refundStatus: "NONE" | "PENDING" | "REFUNDED";
  } | null;
};

/* ------------------------------------------------------------------ */
/* Seller customers                                                    */
/* ------------------------------------------------------------------ */

/** A customer as seen by one seller. Scoped server-side to that seller. */
export type SellerCustomer = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  city: string | null;
  totalOrders: number;
  totalSpent: Money;
  firstOrderAt: string;
  lastOrderAt: string;
};

export type SellerCustomerDetail = SellerCustomer & {
  orders: OrderSummary[];
  addresses: Array<{
    line1: string;
    line2: string | null;
    city: string;
    province: string;
  }>;
};

/* ------------------------------------------------------------------ */
/* Instagram                                                           */
/* ------------------------------------------------------------------ */

export type InstagramConnectionStatus =
  "NOT_CONNECTED" | "CONNECTING" | "CONNECTED" | "EXPIRED" | "ERROR";

export type InstagramConnection = {
  status: InstagramConnectionStatus;
  username: string | null;
  connectedAt: string | null;
  /** Present when `status` is ERROR or EXPIRED. */
  message: string | null;
};

/**
 * The seller's Instagram profile as imported into the portal.
 *
 * This is a record of what Meta returned, not of what the public page shows.
 * A field is null when Instagram did not give us one, and `unavailableFields`
 * names those fields so the portal can say so plainly instead of rendering an
 * empty value as though the seller had left it blank.
 *
 * Nothing here is ever written over the seller's own store name, bio or logo.
 */
export type InstagramProfileImport = {
  username: string;
  /** Instagram's display name. Distinct from the shop's name. */
  name: string | null;
  accountType: string | null;
  biography: string | null;
  /**
   * A copy held in this platform's storage. Never Meta's CDN link, which
   * expires.
   */
  pictureUrl: string | null;
  followersCount: number | null;
  followsCount: number | null;
  mediaCount: number | null;
  unavailableFields: string[];
  syncedAt: string;
  /** The seller's explicit choices about the public page. Off by default. */
  useBiography: boolean;
  usePicture: boolean;
};

/**
 * What the portal's profile card shows.
 *
 * `profile` is null when nothing has been imported yet — which is the normal
 * state before the first sync, and stays the state if Meta refuses.
 */
export type InstagramProfileState = {
  connection: InstagramConnection;
  profile: InstagramProfileImport | null;
};

/**
 * The opted-in parts of a seller's Instagram profile, for the public page.
 *
 * Only ever carries a field the seller turned on and Meta actually returned.
 * It sits beside the store's own branding rather than replacing it in storage,
 * so turning a choice off restores the seller's own text at once.
 */
export type PublicInstagramProfile = {
  username: string;
  /** Present only when the seller opted in and Instagram returned one. */
  biography: string | null;
  pictureUrl: string | null;
};

/**
 * A post available for import.
 *
 * An Instagram post carries a caption and images — never reliable pricing,
 * stock or variants. Those fields are deliberately absent here, and the seller
 * must supply them before an imported draft can be published.
 */
export type InstagramPost = {
  id: string;
  caption: string;
  /** Instagram's own permalink, shown so sellers can confirm the post. */
  permalink: string;
  mediaUrls: string[];
  postedAt: string;
  /** True when this post has already produced a product. */
  alreadyImported: boolean;
};

/* ------------------------------------------------------------------ */
/* Admin                                                               */
/* ------------------------------------------------------------------ */

export type SellerVerificationStatus =
  "PENDING" | "VERIFIED" | "REJECTED" | "SUSPENDED";

export type AdminSeller = {
  id: string;
  storeName: string;
  username: string;
  ownerName: string;
  email: string;
  phone: string;
  city: string | null;
  verification: SellerVerificationStatus;
  instagramUsername: string | null;
  productCount: number;
  orderCount: number;
  joinedAt: string;
};

export type ModerationStatus = "PENDING" | "APPROVED" | "REJECTED";

export type ModerationItem = {
  id: string;
  kind: "STORE" | "PRODUCT";
  title: string;
  storeName: string;
  storeUsername: string;
  imageUrl: string | null;
  submittedAt: string;
  status: ModerationStatus;
  /** Why it was flagged, when it was flagged automatically or by a report. */
  flagReason: string | null;
};

export type DisputeStatus = "OPEN" | "UNDER_REVIEW" | "RESOLVED" | "REJECTED";

export type Dispute = {
  id: string;
  orderReference: string;
  storeName: string;
  customerName: string;
  reason: string;
  amount: Money;
  status: DisputeStatus;
  openedAt: string;
};

/* ------------------------------------------------------------------ */
/* Shared list envelopes                                               */
/* ------------------------------------------------------------------ */

export type Paginated<T> = {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
};

export type ProductSort = "NEWEST" | "POPULAR" | "PRICE_ASC" | "PRICE_DESC";

export type ProductQuery = {
  q?: string;
  categorySlug?: string;
  storeUsername?: string;
  /** Whole rupees, inclusive. */
  minPrice?: number;
  maxPrice?: number;
  sort?: ProductSort;
  page?: number;
  pageSize?: number;
  inStockOnly?: boolean;
};
