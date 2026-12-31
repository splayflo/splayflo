import type { ViewerCollectionSlide } from "./ViewerCarousel.types";

const RUN_STATUSES = new Set<ViewerCollectionSlide["status"]>([
  "streaming",
  "failed",
  "aborted",
]);

/**
 * A slide for a run of the live batch, not a stored version: there is no
 * version to make current until the run has been saved.
 */
export function isRunSlide(slide: ViewerCollectionSlide): boolean {
  return RUN_STATUSES.has(slide.status);
}
