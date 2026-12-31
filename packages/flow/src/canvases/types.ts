import type { Edge, Node, Viewport } from "@xyflow/react";

export type FlowCanvasMeta = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
};

export type FlowCanvasIndex = {
  canvases: FlowCanvasMeta[];
  lastActiveId: string | null;
};

export type FlowCanvasSnapshot = {
  nodes: Node[];
  edges: Edge[];
  viewport: Viewport | null;
};
