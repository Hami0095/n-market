import type { Money } from "./index";

/* ------------------------------------------------------------------ */
/* Theme presets                                                       */
/* ------------------------------------------------------------------ */

/**
 * The five storefront presets.
 *
 * Each changes layout structure — header, product card, grid rhythm, section
 * composition — not merely colour. A store on MINIMAL_LUXURY and a store on
 * STREETWEAR_BOLD do not read as the same page recoloured.
 */
export type StorefrontThemePreset =
  | "MINIMAL_LUXURY"
  | "FASHION_EDITORIAL"
  | "STREETWEAR_BOLD"
  | "MODERN_COLORFUL"
  | "CLEAN_TECH";

/**
 * Approved font combinations.
 *
 * DEFAULT is the marketplace-wide typography and is pre-selected for every
 * store. Switching a theme never changes this — typography is a separate,
 * optional choice, so the design language stays consistent across the
 * marketplace.
 */
export type StorefrontFontPreset =
  "DEFAULT" | "GROTESK" | "EDITORIAL_SERIF" | "TECH_MONO";

export type StorefrontHeaderStyle = "STANDARD" | "CENTERED" | "MINIMAL";
export type StorefrontProductCardStyle = "QUIET" | "FRAMED" | "OVERLAY";
export type StorefrontButtonStyle = "SOLID" | "OUTLINE" | "PILL";
export type StorefrontGridDensity = "SPACIOUS" | "BALANCED" | "DENSE";

/** Brand colours. Validated server-side; hex only, never arbitrary CSS. */
export type StorefrontBrandColors = {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
};

export type StorefrontThemeConfig = {
  preset: StorefrontThemePreset;
  font: StorefrontFontPreset;
  colors: StorefrontBrandColors;
  header: StorefrontHeaderStyle;
  productCard: StorefrontProductCardStyle;
  button: StorefrontButtonStyle;
  grid: StorefrontGridDensity;
  /** Products per row at the widest breakpoint. */
  productGridColumns: 2 | 3 | 4;
};

/* ------------------------------------------------------------------ */
/* Homepage sections                                                   */
/* ------------------------------------------------------------------ */

export type StorefrontSectionKind =
  | "HERO"
  | "PROMO"
  | "FEATURED_PRODUCTS"
  | "FEATURED_COLLECTIONS"
  | "CATEGORY_NAV"
  | "NEW_ARRIVALS"
  | "BEST_SELLERS"
  | "BRAND_INTRO";

/**
 * One homepage section.
 *
 * `content` is a small, validated bag of fields; which ones a section uses
 * depends on its kind. Nothing here is rendered as markup — seller input is
 * text, image URLs and ids only, never HTML, CSS or script.
 */
export type StorefrontSection = {
  id: string;
  kind: StorefrontSectionKind;
  enabled: boolean;
  content: {
    heading?: string;
    subheading?: string;
    body?: string;
    imageUrl?: string | null;
    ctaLabel?: string;
    ctaHref?: string;
    /** Product or category ids this section features. */
    itemIds?: string[];
    limit?: number;
  };
};

/** Section order is the array order. */
export type StorefrontHomepageConfig = {
  sections: StorefrontSection[];
};

/* ------------------------------------------------------------------ */
/* Draft and published                                                 */
/* ------------------------------------------------------------------ */

export type StorefrontConfig = {
  theme: StorefrontThemeConfig;
  homepage: StorefrontHomepageConfig;
};

export type StorefrontConfigState = {
  draft: StorefrontConfig;
  /** Null until the seller publishes for the first time. */
  published: StorefrontConfig | null;
  publishedAt: string | null;
  /** True when the draft differs from what customers currently see. */
  hasUnpublishedChanges: boolean;
};

/* ------------------------------------------------------------------ */
/* Onboarding                                                          */
/* ------------------------------------------------------------------ */

export type SellerOnboardingStep =
  "BUSINESS" | "BRAND" | "CATALOGUE" | "REVIEW" | "COMPLETE";

export type SellerOnboardingBusiness = {
  storeName: string;
  username: string;
  categoryId: string | null;
  instagramUsername: string | null;
  description: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
};

/**
 * Saved onboarding answers.
 *
 * Partial by design: a seller can leave at any point and resume. Nothing here
 * is authoritative once the store exists — it is a resumable form, not a
 * second source of truth.
 */
export type SellerOnboardingState = {
  step: SellerOnboardingStep;
  business: Partial<SellerOnboardingBusiness>;
  /** Set once the store row exists. */
  storeId: string | null;
  completedAt: string | null;
  /** What still blocks publishing, in words the seller can act on. */
  publishBlockers: string[];
};

/* ------------------------------------------------------------------ */
/* Admin-assisted onboarding                                           */
/* ------------------------------------------------------------------ */

export type AssistanceRequestStatus =
  | "REQUESTED"
  | "ACKNOWLEDGED"
  | "AWAITING_ACCESS"
  | "IN_PROGRESS"
  | "AWAITING_SELLER_REVIEW"
  | "COMPLETED"
  | "CANCELLED";

export type AssistanceRequest = {
  id: string;
  /** The seller this request is about, needed to ask them for access. */
  sellerProfileId: string;
  status: AssistanceRequestStatus;
  note: string | null;
  storeId: string | null;
  storeName: string | null;
  sellerName: string;
  sellerEmail: string | null;
  sellerPhone: string | null;
  assignedAdminName: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};

/**
 * Capabilities a seller can delegate.
 *
 * There is deliberately no permission for credentials, payouts, settlements,
 * customer records or financial data. Those are not delegable at all, so they
 * cannot be requested by mistake.
 */
export type DelegatedPermission =
  | "STORE_PROFILE_EDIT"
  | "STORE_BRANDING_EDIT"
  | "STORE_THEME_MANAGE"
  | "STORE_HOMEPAGE_MANAGE"
  | "PRODUCT_CREATE"
  | "PRODUCT_EDIT"
  | "PRODUCT_IMAGE_MANAGE"
  | "CATALOGUE_MANAGE"
  | "STORE_CONTENT_MANAGE";

export type DelegatedAccessStatus =
  "REQUESTED" | "GRANTED" | "DECLINED" | "REVOKED" | "EXPIRED";

export type DelegatedAccessGrant = {
  id: string;
  /** Whose store this grant is over. */
  sellerProfileId: string;
  status: DelegatedAccessStatus;
  adminName: string;
  sellerName: string;
  storeName: string | null;
  requestedPermissions: DelegatedPermission[];
  /** Empty until the seller approves. Never wider than what was requested. */
  grantedPermissions: DelegatedPermission[];
  reason: string | null;
  createdAt: string;
  grantedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  assistanceRequestId: string | null;
};

/** What an admin currently holds over one seller, if anything. */
export type AssistedModeState = {
  active: boolean;
  grant: DelegatedAccessGrant | null;
};

/** Human labels for the permission list shown to a seller before approving. */
export const DELEGATED_PERMISSION_LABELS: Record<DelegatedPermission, string> =
  {
    STORE_PROFILE_EDIT: "Edit store name, handle and description",
    STORE_BRANDING_EDIT: "Upload your logo and set brand colours",
    STORE_THEME_MANAGE: "Choose and configure your storefront theme",
    STORE_HOMEPAGE_MANAGE: "Arrange your homepage sections",
    PRODUCT_CREATE: "Add products",
    PRODUCT_EDIT: "Edit product details, prices and stock",
    PRODUCT_IMAGE_MANAGE: "Upload and arrange product images",
    CATALOGUE_MANAGE: "Organise categories and collections",
    STORE_CONTENT_MANAGE:
      "Import Instagram posts and curate the content on your profile",
  };

/** An audit entry for something done under a grant. */
export type DelegatedAuditEntry = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  adminName: string;
  createdAt: string;
  metadata: Record<string, unknown> | null;
};

export type { Money };
