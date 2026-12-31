import * as React from "react";

/**
 * Per-viewer-node state bag. ViewerNode provides one stable Map per node
 * instance; renderers stash UI state (e.g. JSON tree expansion) in it so the
 * state survives the expand/collapse remount (content moves between the card
 * and the fullscreen portal).
 */
export const ViewerStateContext = React.createContext<Map<
  string,
  unknown
> | null>(null);
