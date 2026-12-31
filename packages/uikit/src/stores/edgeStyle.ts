import { persistentAtom } from "@nanostores/persistent";
import { useStore } from "@nanostores/react";

/**
 * How wires are drawn. `curved` is the bezier every canvas shipped with;
 * `orthogonal` runs the routing solver in `utils/routing`, which threads wires
 * around cards at right angles.
 *
 * Curved is the default because it is the cheaper and calmer read on a sparse
 * canvas: the router earns its cost only once wires start crossing cards.
 */
export type EdgeStyle = "curved" | "orthogonal";

const EDGE_STYLES: readonly EdgeStyle[] = ["curved", "orthogonal"];

export function isEdgeStyle(value: unknown): value is EdgeStyle {
  return EDGE_STYLES.some((style) => style === value);
}

/** Persisted per browser, like the canvas theme beside it in the orb menu. */
export const edgeStyleStore = persistentAtom<EdgeStyle>("edge-style", "curved");

/** Validated read — stale/hand-edited storage can never reach the renderer. */
export function getEdgeStyle(): EdgeStyle {
  const value: unknown = edgeStyleStore.get();
  return isEdgeStyle(value) ? value : "curved";
}

/** Reactive validated read, for components that draw differently per style. */
export function useEdgeStyle(): EdgeStyle {
  const value: unknown = useStore(edgeStyleStore);
  return isEdgeStyle(value) ? value : "curved";
}
