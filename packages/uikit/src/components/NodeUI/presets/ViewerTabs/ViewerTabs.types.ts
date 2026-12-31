import type * as React from "react";
import type { ViewerCarouselNavigation } from "../ViewerCarousel";
import type { ViewerCollectionSlide } from "../ViewerCarousel/ViewerCarousel.types";

export type ViewerTabsProps = {
  slides: readonly ViewerCollectionSlide[];
  currentKey: string | null;
  onCurrentKeyChange?: (key: string) => void;
  onRequestPayloads?: (keys: readonly string[]) => void;
  /** Keys entering the column's viewport, so the owner can load headings. */
  onRequestThumbs?: (keys: readonly string[]) => void;
  renderSlide: (slide: ViewerCollectionSlide) => React.ReactNode;
  /** Makes a version the source's current one; offered under the list. */
  onSelectVersion?: (key: string) => void;
  selectingVersion?: boolean;
  /** Above the pane: the slide on show is not what the node passes on. */
  notice?: string;
  className?: string;
  /** Shared with ViewerCarousel so ViewerOverlay drives either the same way. */
  navigationRef?: React.RefObject<ViewerCarouselNavigation | null>;
};
