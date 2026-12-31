import type { FlowNodeSpec } from "../../registry/types";

/**
 * A new viewer starts at the LLM card's width and a 4:3 aspect ratio.
 * Loading media can change the size.
 */
export const VIEWER_INITIAL_WIDTH = 384;
export const VIEWER_INITIAL_HEIGHT = 288;

// The viewer's state is app-supplied, so these are plain strings. `mode`
// (cursor/gallery) and `cardFit` are absent on purpose: the first is which
// view you are looking at, the second is what a resize wrote down.
const VIEWER_UNDOABLE_DATA_KEYS: readonly string[] = [];

/**
 * Creates a generic viewer node definition.
 * Viewers are output/inspection nodes that display wired data.
 *
 * The bound component (`createViewerNode`) also supports a "gallery" mode
 * toggle that renders the source's whole collection history as tiles instead
 * of the single cursor value. The mode only picks which render path runs —
 * it never changes wire validation — so the spec below stays unaware of it.
 *
 * @param viewerDataHandle - Handle ID for receiving data input
 * @param stateCreator - Function to create domain-specific viewer node state
 * @param outHandle - The pass-through output, for an app whose viewer passes
 *   its input on (`createViewerNode`'s `passThrough`); none by default
 * @returns A viewer node definition ready for registry assembly
 */
export function createViewerNodeDefinition<
  TState extends Record<string, unknown>,
>(
  viewerDataHandle: string,
  stateCreator: () => TState,
  outHandle?: string
): FlowNodeSpec<TState, "viewer"> {
  return {
    kind: "viewer",
    title: "Viewer",
    defaultPosition: { x: 360, y: 0 },
    initialWidth: VIEWER_INITIAL_WIDTH,
    initialHeight: VIEWER_INITIAL_HEIGHT,
    createState: stateCreator,
    inputs: [viewerDataHandle],
    outputs: outHandle === undefined ? [] : [outHandle],
    // The pass-through's `value`/`datatype` are free-node output.
    ...(outHandle === undefined
      ? {}
      : { localDataKeys: ["value", "datatype"] }),
    undoableDataKeys: VIEWER_UNDOABLE_DATA_KEYS,
  };
}

/**
 * Determines viewer node state based on wired input count and payload.
 * Used to visually represent whether the viewer has data to display.
 */
export function getViewerNodeState(
  wiredCount: number,
  payload: unknown
): "idle" | "ready" | "complete" {
  if (wiredCount === 0) {
    return "idle";
  }
  return payload === undefined ? "ready" : "complete";
}
