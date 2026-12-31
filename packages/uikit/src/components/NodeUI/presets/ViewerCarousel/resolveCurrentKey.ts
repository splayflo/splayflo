import type { ViewerCollectionSlide } from "./ViewerCarousel.types";

/** Mount-time resolution: keep the stored key if it still exists, else newest. */
export function resolveCurrentKey(
  slides: readonly ViewerCollectionSlide[],
  storedKey: string | null
): string | null {
  if (slides.length === 0) {
    return null;
  }
  const stored = slides.find((slide) => slide.key === storedKey);
  return stored ? stored.key : (slides[0]?.key ?? null);
}
