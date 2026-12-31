import * as React from "react";
import type { ViewerNodeSize } from "./ViewerNode.types";

/** Natural media pixels, or laid-out content pixels for controls that cannot scale. */
export type ViewerMediaSizeReporter = (
  media: ViewerNodeSize,
  pane: Element,
  sizing?: "content"
) => void;

/**
 * ViewerNode provides a reporter around its cursor-mode content, so the card
 * can size itself to the media. Gallery slides and the fullscreen overlay have
 * none: there media only scales to the pane it is given.
 */
export const ViewerMediaSizeContext =
  React.createContext<ViewerMediaSizeReporter | null>(null);
