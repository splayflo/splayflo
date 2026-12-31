import type { ViewerCollectionSlide } from "./ViewerCarousel.types";

/**
 * What a gallery says when the slide on show is not the one the node passes
 * on: the source's selected version always passes, whatever is viewed.
 * Undefined while the viewed slide is the one passed on, and when the source
 * selects none (a reduce of many passes them all).
 */
export function notPassedNotice(
  slides: readonly ViewerCollectionSlide[],
  viewed: ViewerCollectionSlide | undefined
): string | undefined {
  const passed = slides.find((slide) => slide.isSelectedVersion === true);
  if (passed === undefined || viewed === undefined || viewed === passed) {
    return undefined;
  }
  const label =
    passed.takePosition !== undefined
      ? `Take ${passed.takePosition}${passed.versionNumber === undefined ? "" : ` · v${passed.versionNumber}`}`
      : passed.versionNumber === undefined
        ? `${passed.ordinal}`
        : `v${passed.versionNumber}`;
  return `Not passed on · ${label} is`;
}
