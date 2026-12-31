import type {
  Connection,
  Edge,
  Node,
  Rect,
  Viewport,
  ViewportHelperFunctionOptions,
  XYPosition,
} from "@xyflow/react";

export type FlowGestureHandle = { nodeId: string; handleId: string };

type GestureRelease =
  | { status: "committed"; edge: Edge }
  | { status: "missed" | "mismatched" | "canceled" };

type PresentationGeometry = {
  cards: { nodeId: string; bounds: Rect }[];
  viewport: Viewport;
  stage: { width: number; height: number };
  settled: boolean;
  manipulating: boolean;
};

/** Bounded gesture input. It exposes no node-creation or data-patching methods. */
export type FlowGestureController = {
  pointFor: (handle: FlowGestureHandle) => XYPosition | null;
  clientPointFor: (handle: FlowGestureHandle) => XYPosition | null;
  pointToClient: (point: XYPosition) => XYPosition;
  pointFromClient: (point: XYPosition) => XYPosition;
  geometry: () => PresentationGeometry;
  /** A transform-only update supplies its zoom; card geometry is unchanged. */
  observe: (listener: (cameraZoom?: number) => void) => () => void;
  hasConnection: (from: FlowGestureHandle, to: FlowGestureHandle) => boolean;
  canConnect: (from: FlowGestureHandle, to: FlowGestureHandle) => boolean;
  beginGesture: (handle: FlowGestureHandle) => symbol | null;
  moveGesture: (id: symbol, point: XYPosition) => void;
  candidateFor: (id: symbol) => FlowGestureHandle | null;
  releaseGesture: (
    id: symbol,
    expected?: FlowGestureHandle,
    isCurrent?: () => boolean
  ) => Promise<GestureRelease>;
  cancelGesture: (id: symbol) => void;
  setViewport: (
    viewport: Viewport,
    transition?: number | ViewportHelperFunctionOptions
  ) => Promise<boolean>;
  interruptViewport: () => void;
  applyLayout: (
    positions: Readonly<Record<string, XYPosition>>
  ) => Promise<boolean>;
  /** Socket spike compatibility. New drivers use the identity-bearing methods. */
  subscribe: (listener: (dragging: boolean) => void) => () => void;
  begin: (handle: FlowGestureHandle) => boolean;
  move: (point: XYPosition) => void;
  end: () => void;
  cancel: () => void;
  fit: () => Promise<boolean>;
  inspect: () => {
    nodes: Node[];
    edges: Edge[];
    viewport: Viewport;
    dragging: boolean;
  };
};

export type FlowPresentation = {
  /** The only authored connections the director may start or commit. */
  connections: readonly Connection[];
  onController: (controller: FlowGestureController | null) => void;
};

export type FlowSandbox = {
  camera: "bounded" | "fixed";
  onCameraInput: () => void;
  onController: FlowPresentation["onController"];
};
