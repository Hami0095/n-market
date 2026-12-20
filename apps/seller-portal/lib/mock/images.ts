/**
 * Placeholder imagery for development. Not product photography — see the
 * equivalent note in the marketplace app.
 */
const HOST = "https://picsum.photos/seed";

export function placeholderProductImage(seed: string, size = 900): string {
  return `${HOST}/${encodeURIComponent(`p-${seed}`)}/${size}/${Math.round(size * 1.25)}`;
}

export function placeholderStoreLogo(seed: string): string {
  return `${HOST}/${encodeURIComponent(`logo-${seed}`)}/200/200`;
}

export function placeholderCover(seed: string): string {
  return `${HOST}/${encodeURIComponent(`cover-${seed}`)}/1600/600`;
}
