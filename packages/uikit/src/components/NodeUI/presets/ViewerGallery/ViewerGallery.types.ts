import type { ViewerCollectionSlide } from "../ViewerCarousel/ViewerCarousel.types";

export type ViewerGalleryProps = {
  slides: readonly ViewerCollectionSlide[];
  currentKey: string | null;
  onSelect?: (key: string) => void;
  /**
   * Makes a version the source's current one. A check button in the corner
   * where the current version carries its check, shown on hover.
   */
  onSelectVersion?: (key: string) => void;
  selectingVersion?: boolean;
  /** Keys entering the strip's viewport, so the owner can load previews. */
  onRequestThumbs?: (keys: readonly string[]) => void;
  className?: string;
};
