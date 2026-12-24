import type { PublicStore } from "@marketplace/types";

/**
 * What a seller's public page should actually show for their photo and bio.
 *
 * A seller can choose to show their Instagram profile photo or bio instead of
 * the shop's own logo and description. That choice is a display rule, not a
 * data change: `store.logoUrl` and `store.bio` keep the seller's own work, and
 * the API only ever sends an imported field once the seller opted into it. So
 * the choice is resolved here, at the point of rendering, and switching it off
 * brings their own text straight back.
 *
 * `bioFromInstagram` exists so a page can attribute the text. Showing somebody
 * else's platform's copy as the shop's own description would be the quiet kind
 * of dishonest.
 */
export function displayedBranding(store: PublicStore) {
  const imported = store.instagramProfile;
  return {
    avatarUrl: imported?.pictureUrl ?? store.logoUrl,
    bio: imported?.biography ?? store.bio,
    bioFromInstagram: Boolean(imported?.biography),
    avatarFromInstagram: Boolean(imported?.pictureUrl),
    instagramUsername: imported?.username ?? null,
  };
}
