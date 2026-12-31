import type { ViewerCollectionSlide } from "./ViewerCarousel.types";

/**
 * Where the carousel should sit after the collection changed underneath it.
 * Rules, in order: follow the newest if the user was already there; hold the
 * current item if it survived; otherwise clamp to the survivor nearest its old
 * position — never fling to the opposite end of a 50-item history.
 */
export function nextIndexOnCollectionChange(
  prev: readonly ViewerCollectionSlide[],
  next: readonly ViewerCollectionSlide[],
  currentKey: string | null,
  options: { holdCurrent?: boolean } = {}
): number {
  if (next.length === 0) {
    return 0;
  }
  const previousIndex = prev.findIndex((slide) => slide.key === currentKey);
  if (previousIndex === 0 && options.holdCurrent !== true) {
    return 0;
  }
  const held = next.findIndex((slide) => slide.key === currentKey);
  if (held !== -1) {
    return held;
  }
  const target = previousIndex === -1 ? 0 : previousIndex;
  return Math.min(target, next.length - 1);
}
