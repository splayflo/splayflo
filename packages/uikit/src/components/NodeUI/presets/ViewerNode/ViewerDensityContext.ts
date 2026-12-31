import * as React from "react";

export type ViewerDensity = "node" | "expanded" | "fit";

/**
 * Where the viewer subtree is rendering: inside the node card, in the
 * fullscreen overlay, or inside a pane that already has a fixed height ("fit" —
 * the carousel track). Not a prop: ViewerNode builds the collection element once
 * and hands the same element to both places, so the answer is only known at the
 * point of render.
 */
export const ViewerDensityContext = React.createContext<ViewerDensity>("node");

export function useViewerDensity(): ViewerDensity {
  return React.useContext(ViewerDensityContext);
}
