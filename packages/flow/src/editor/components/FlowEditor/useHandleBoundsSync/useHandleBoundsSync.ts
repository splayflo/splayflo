import { useStoreApi } from "@xyflow/react";
import * as React from "react";
import {
  type Corner,
  handleBoundsDivergence,
  type StoredHandle,
} from "./handleBoundsDivergence";

/** Sub-pixel noise is not a bug; a socket that moved a row is. */
const TOLERANCE_PX = 1;
const SCAN_INTERVAL_MS = 500;

type Measurement = { id: string; nodeElement: HTMLDivElement; force: true };

// React Flow renders every node wrapper as a div; the narrowing keeps
// `updateNodeInternals` typed without an assertion.
function nodeElement(root: ParentNode, nodeId: string): HTMLDivElement | null {
  const found = root.querySelector(
    `.react-flow__node[data-id="${CSS.escape(nodeId)}"]`
  );
  return found instanceof HTMLDivElement ? found : null;
}

function liveCorners(node: HTMLDivElement): Record<string, Corner> {
  const corners: Record<string, Corner> = {};
  for (const handle of node.querySelectorAll(".react-flow__handle")) {
    const id = handle.getAttribute("data-handleid");
    if (id) {
      const rect = handle.getBoundingClientRect();
      corners[id] = { left: rect.left, top: rect.top };
    }
  }
  return corners;
}

function storedHandles(
  bounds:
    | readonly { id?: string | null; x: number; y: number }[]
    | null
    | undefined
): StoredHandle[] {
  const handles: StoredHandle[] = [];
  for (const bound of bounds ?? []) {
    if (bound.id) {
      handles.push({ id: bound.id, x: bound.x, y: bound.y });
    }
  }
  return handles;
}

/**
 * Keeps React Flow's cached handle positions honest.
 *
 * React Flow measures where each socket sits inside its node once, then
 * re-measures only when the node's border box resizes or its type/handle-position
 * props change (`useResizeObserver` in @xyflow/react). A socket that moves for
 * any other reason — an inner row appearing while the node's outer size is
 * pinned by NodeResizer, a late-loading font or image reflowing content, a row
 * swapping between its inline and wired bodies — leaves every edge on that
 * handle drawn to the old spot. The wire visibly misses the socket and stays
 * wrong until the node happens to be resized or dragged.
 *
 * So this compares the cache against the DOM and forces a re-measure on the
 * nodes that drifted. Polling rather than reacting to renders on purpose: the
 * reflows that cause this are often not React commits at all.
 */
export function useHandleBoundsSync(
  warn: boolean
): (ids: ReadonlySet<string>) => void {
  const store = useStoreApi();
  const measure = React.useCallback(
    (ids: ReadonlySet<string>) => {
      const { domNode, updateNodeInternals } = store.getState();
      if (!domNode) {
        return;
      }
      const updates = new Map<string, Measurement>();
      for (const id of ids) {
        const element = nodeElement(domNode, id);
        if (element) {
          updates.set(id, { id, nodeElement: element, force: true });
        }
      }
      if (updates.size > 0) {
        updateNodeInternals(updates);
      }
    },
    [store]
  );
  React.useEffect(() => {
    const reported = new Set<string>();
    const scan = () => {
      const { nodeLookup, transform, updateNodeInternals } = store.getState();
      const zoom = transform[2];
      const stale = new Map<string, Measurement>();
      for (const [nodeId, node] of nodeLookup) {
        const element = nodeElement(document, nodeId);
        const bounds = node.internals.handleBounds;
        if (!element) {
          continue;
        }
        // A node hydrated from a canvas snapshot arrives with `measured` but
        // no handle bounds (React Flow only keeps bounds it measured itself),
        // and its resize observation can settle without ever producing one —
        // the element is already the size the snapshot recorded. React Flow
        // then treats the node as unmeasured for good: edges route from
        // nothing, and a definition's `initialWidth`/`initialHeight` hint
        // stays glued on as an inline size the card cannot shrink out of.
        // One forced measure ends that state; the next scan sees bounds.
        if (!bounds) {
          stale.set(nodeId, { id: nodeId, nodeElement: element, force: true });
          continue;
        }
        const rect = element.getBoundingClientRect();
        const found = handleBoundsDivergence(
          {
            nodeId,
            nodeCorner: { left: rect.left, top: rect.top },
            zoom,
            stored: [
              ...storedHandles(bounds.source),
              ...storedHandles(bounds.target),
            ],
            live: liveCorners(element),
          },
          TOLERANCE_PX
        );
        if (found.length === 0) {
          continue;
        }
        stale.set(nodeId, { id: nodeId, nodeElement: element, force: true });
        if (!warn) {
          continue;
        }
        for (const divergence of found) {
          const key = `${divergence.nodeId}:${divergence.handleId}:${divergence.dx}:${divergence.dy}`;
          if (!reported.has(key)) {
            reported.add(key);
            console.warn(
              "[handle-bounds] socket moved without re-measure, healing",
              divergence
            );
          }
        }
      }
      if (stale.size > 0) {
        updateNodeInternals(stale);
      }
    };
    const timer = window.setInterval(scan, SCAN_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [store, warn]);
  return measure;
}
