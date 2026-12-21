import type { CreatorProfile, CreatorSummary } from "@marketplace/types";
import { mockStoreCards, mockStores } from "./stores";
import { mockStoreContent } from "./content";

/**
 * Sample creator profiles, for designing the profile page locally.
 *
 * Counts are derived from the same sample stores and content the rest of the
 * app uses, so the page never shows a figure that disagrees with the grid
 * underneath it.
 */

export function mockCreatorProfile(username: string): CreatorProfile {
  const store = mockStores.find((entry) => entry.username === username);
  if (!store) throw new Error("That creator could not be found.");

  return {
    id: store.id,
    name: store.name,
    username: store.username,
    bio: store.bio,
    logoUrl: store.logoUrl,
    instagramUsername: store.instagramUsername,
    verified: false,
    joinedAt: store.createdAt,
    // No invented audience: sample profiles start with no followers, the same
    // as a real store on the day it opens.
    followerCount: 0,
    postCount: mockStoreContent(username).length,
    productCount: store.productCount,
  };
}

export function mockCreatorSummaries(exclude?: string): CreatorSummary[] {
  return mockStoreCards
    .filter((store) => store.username !== exclude)
    .map((store) => ({
      id: store.id,
      name: store.name,
      username: store.username,
      logoUrl: store.logoUrl,
      followerCount: 0,
      postCount: mockStoreContent(store.username).length,
    }));
}
