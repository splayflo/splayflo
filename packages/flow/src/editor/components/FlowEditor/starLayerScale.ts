/**
 * Scale a star layer takes for a given canvas zoom, damped by its depth.
 *
 * The sky is far away: it scales and translates at a fraction of the canvas
 * rate, and a lower `depth` means further away. Damping is not cosmetic —
 * stars are held at a legible screen size, so an undamped layer would pack
 * 25× the stars onto the screen at the 0.2 minimum zoom and read as noise.
 * Exponents below 1 keep density in a usable band while the parallax stays
 * obvious, and spreading depths across layers is what separates them visually.
 */
export function starLayerScale(zoom: number, depth: number): number {
  return zoom ** depth;
}
