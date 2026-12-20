/**
 * Placeholder imagery for development and design review.
 *
 * These are NOT product photographs. Each URL resolves to a deterministic
 * stock photo keyed by the product or store slug, so layouts can be judged
 * with real images at real aspect ratios without shipping fake product shots.
 * Replace this module's output with seller-uploaded media once the catalogue
 * API and image storage are connected.
 */
const HOST = "https://picsum.photos/seed";

export function placeholderProductImage(seed: string, size = 900): string {
  return `${HOST}/${encodeURIComponent(`p-${seed}`)}/${size}/${Math.round(size * 1.25)}`;
}

export function placeholderStoreLogo(seed: string, size = 200): string {
  return `${HOST}/${encodeURIComponent(`logo-${seed}`)}/${size}/${size}`;
}

export function placeholderCover(seed: string): string {
  return `${HOST}/${encodeURIComponent(`cover-${seed}`)}/1600/600`;
}
