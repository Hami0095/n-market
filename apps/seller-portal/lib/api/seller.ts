import type {
  InstagramConnection,
  PublicStore,
  SellerStore,
  StoreAppearance,
  StoreAudience,
  StoreThemePreset,
} from "@marketplace/types";
import { api, withMockFallback } from "./client";
import { mockSellerStore } from "../mock/store";

/**
 * The signed-in seller's own store.
 *
 * What the API persists today is narrower than what this portal edits. These
 * endpoints exist:
 *
 *   POST  /seller/onboarding   creates the seller profile and store
 *   GET   /seller/me           returns { store: SellerStore }
 *   PATCH /seller/store        name, slug, bio, colours, theme, contact, status
 *
 * Cover image, font, layout, grid columns, policies and delivery settings are
 * NOT persisted anywhere yet, so they are filled with defaults on read and
 * dropped on write. See `docs/api/frontend-endpoints.md`.
 */

export type SellerStoreView = PublicStore & {
  /** Whether the storefront is visible to customers. */
  published: boolean;
  instagram: InstagramConnection;
};

type StoreEnvelope = { store: SellerStore };

/**
 * The API stores three themes; this portal offers four presets. Anything it
 * cannot represent is mapped to the nearest one rather than silently lost.
 */
const THEME_FROM_API: Record<SellerStore["theme"], StoreThemePreset> = {
  MINIMAL: "MINIMAL",
  CLASSIC: "ARTISAN",
  BOLD: "VIBRANT",
};

const THEME_TO_API: Record<StoreThemePreset, SellerStore["theme"]> = {
  MINIMAL: "MINIMAL",
  ARTISAN: "CLASSIC",
  VIBRANT: "BOLD",
  TECH: "MINIMAL",
};

/** Adapts the API's store to the shape this portal renders. */
function toStoreView(store: SellerStore): SellerStoreView {
  return {
    id: store.id,
    name: store.name,
    username: store.slug,
    bio: store.bio,
    logoUrl: store.logoUrl,
    coverImageUrl: store.coverImageUrl,
    instagramUsername: store.instagramUsername,
    // The imported Instagram profile is read from /instagram/profile, which
    // carries the seller's own opt-in state. This endpoint is about the store
    // the seller wrote, so it reports none.
    instagramProfile: null,
    appearance: {
      theme: THEME_FROM_API[store.theme],
      primaryColor: store.primaryColor,
      secondaryColor: store.secondaryColor,
      // Not persisted yet; these are the defaults the storefront renders with.
      font: "SANS",
      layout: "STANDARD",
      productGridColumns: 3,
    },
    policies: { returns: null, shipping: null, exchange: null },
    delivery: {
      flatFee: null,
      freeAbove: null,
      estimatedDaysMin: null,
      estimatedDaysMax: null,
      cities: [],
    },
    contactEmail: store.contactEmail,
    contactPhone: store.contactPhone,
    city: null,
    productCount: 0,
    categories: [],
    createdAt: store.createdAt,
    published: store.status === "ACTIVE",
    /**
     * A handle the seller typed is not a connected account. The real state
     * comes from the Instagram connection endpoint, which does not exist yet,
     * so this reports NOT_CONNECTED rather than inventing a connection.
     */
    instagram: {
      status: "NOT_CONNECTED",
      username: store.instagramUsername,
      connectedAt: null,
      message: null,
    },
  };
}

export function getMyStore(): Promise<SellerStoreView> {
  return withMockFallback(
    "GET /seller/me",
    async () =>
      toStoreView((await api.request<StoreEnvelope>("/seller/me")).store),
    () => mockSellerStore,
  );
}

/**
 * Creates the seller profile and store.
 *
 * This is onboarding's first step, and it is a different endpoint from the
 * settings update: a customer does not have the SELLER role yet, so
 * `PATCH /seller/store` would be refused. This call is what grants it.
 */
export async function createStore(input: {
  name: string;
  username: string;
  bio: string | null;
}): Promise<SellerStoreView> {
  const result = await api.request<StoreEnvelope>("/seller/onboarding", {
    method: "POST",
    body: JSON.stringify({
      storeName: input.name,
      slug: input.username,
      ...(input.bio ? { bio: input.bio } : {}),
    }),
  });
  return toStoreView(result.store);
}

export async function updateIdentity(input: {
  name: string;
  username: string;
  bio: string | null;
}): Promise<SellerStoreView> {
  const result = await api.request<StoreEnvelope>("/seller/store", {
    method: "PATCH",
    body: JSON.stringify({
      storeName: input.name,
      slug: input.username,
      bio: input.bio ?? undefined,
    }),
  });
  return toStoreView(result.store);
}

/**
 * Saves appearance.
 *
 * Only the theme and the two brand colours are persisted. Font, layout and
 * grid columns have nowhere to be stored yet — they still drive the live
 * preview, but they will not survive a reload.
 */
export async function updateAppearance(
  appearance: StoreAppearance,
): Promise<SellerStoreView> {
  const result = await api.request<StoreEnvelope>("/seller/store", {
    method: "PATCH",
    body: JSON.stringify({
      theme: THEME_TO_API[appearance.theme],
      primaryColor: appearance.primaryColor,
      secondaryColor: appearance.secondaryColor,
    }),
  });
  return toStoreView(result.store);
}

export function updateBusinessInfo(input: Record<string, unknown>) {
  return api.request<SellerStoreView>("/seller/store/business", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

/** Publishes or unpublishes the storefront. */
export async function setPublished(
  published: boolean,
): Promise<SellerStoreView> {
  const result = await api.request<StoreEnvelope>("/seller/store", {
    method: "PATCH",
    body: JSON.stringify({ status: published ? "ACTIVE" : "INACTIVE" }),
  });
  return toStoreView(result.store);
}

/**
 * Uploads a store image.
 *
 * Sent as multipart form data so the file never passes through JSON, and the
 * server — not the browser — decides where it is stored. Both `logo` and
 * `cover` are real endpoints; the two kinds are filed separately on the server.
 */
export async function uploadStoreImage(
  kind: "logo" | "cover",
  file: File,
): Promise<SellerStoreView> {
  const body = new FormData();
  body.append("file", file);
  const result = await api.request<StoreEnvelope>(`/seller/store/${kind}`, {
    method: "POST",
    body,
  });
  return toStoreView(result.store);
}

/**
 * How many people follow this store.
 *
 * A count and nothing else — there is no follower list and no growth series,
 * because the portal is a working tool and a seller cannot act on either.
 *
 * Falls back to zero rather than to an invented figure, so an unavailable
 * endpoint reads as "no followers yet", never as a number nobody produced.
 */
export function getAudience(): Promise<StoreAudience> {
  return withMockFallback(
    "GET /seller/audience",
    () => api.request<StoreAudience>("/seller/audience"),
    () => ({ followerCount: 0 }),
  );
}
