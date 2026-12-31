import type { Edge, Node } from "@xyflow/react";

/** Domain-owned route metadata; no URLs or persistent viewing state. */
export type ViewerComparisonOrigin = {
  nodeIds: string[];
  ownerId: string | null;
  assetId: string | null;
  gallery: boolean;
};

export type ResolveViewerComparisonOrigin = (input: {
  nodes: readonly Node[];
  edges: readonly Edge[];
  sourceId: string;
  sourceHandle: string;
}) => ViewerComparisonOrigin;
