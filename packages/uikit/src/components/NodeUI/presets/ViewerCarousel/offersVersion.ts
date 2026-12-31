import { isRunSlide } from "./isRunSlide";
import type { ViewerCollectionSlide } from "./ViewerCarousel.types";

/**
 * Whether the viewer offers to make this slide the source's current version:
 * a stored version that is not current already. The current one carries the
 * check instead.
 */
export function offersVersion(slide: ViewerCollectionSlide): boolean {
  return !(
    isRunSlide(slide) ||
    slide.isSelectedVersion === true ||
    slide.takePosition !== undefined
  );
}
