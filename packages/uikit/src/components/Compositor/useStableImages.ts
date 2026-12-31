import * as React from "react";
import type { CompositionImage } from "@/components/Compositor/types";

function sameImage(a: CompositionImage, b: CompositionImage): boolean {
  return (
    a.id === b.id &&
    a.label === b.label &&
    a.source?.url === b.source?.url &&
    a.source?.width === b.source?.width &&
    a.source?.height === b.source?.height
  );
}

/**
 * The owner may rebuild its `images` array on every render. Panels memoised on
 * that array would then re-render for nothing, so keep the first array for as
 * long as every image still reads the same.
 */
export function useStableImages(
  images: readonly CompositionImage[]
): readonly CompositionImage[] {
  const kept = React.useRef(images);
  const same =
    kept.current.length === images.length &&
    kept.current.every((image, index) => {
      const next = images[index];
      return next !== undefined && sameImage(image, next);
    });
  if (!same) {
    kept.current = images;
  }
  return kept.current;
}
