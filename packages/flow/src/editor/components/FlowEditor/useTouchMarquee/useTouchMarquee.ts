import { type Node, useReactFlow, useStoreApi } from "@xyflow/react";
import { areSetsEqual, getNodesInside } from "@xyflow/system";
import * as React from "react";
import { rectFromPoints } from "./rectFromPoints";
import type { Rect } from "./types";

type MarqueeStart = { pointerId: number; clientX: number; clientY: number };

/**
 * A selection marquee driven by one finger, for touch what Shift+drag is for a
 * mouse. It behaves like React Flow's own marquee: it replaces the selection,
 * selects the nodes that lie wholly inside it while the finger moves, and on
 * lift sets `nodesSelectionActive` — React Flow's own box is hidden, and the
 * temporary group shows around the selection instead.
 *
 * `marquee` is the swept rect in container coordinates, for drawing.
 */
export function useTouchMarquee(
  containerRef: React.RefObject<HTMLDivElement | null>
): {
  marquee: Rect | null;
  startMarquee: (start: MarqueeStart) => void;
} {
  const reactFlow = useReactFlow<Node>();
  const store = useStoreApi();
  const [marquee, setMarquee] = React.useState<Rect | null>(null);
  const endRef = React.useRef<(() => void) | null>(null);

  React.useEffect(() => () => endRef.current?.(), []);

  const startMarquee = React.useCallback(
    ({ pointerId, clientX, clientY }: MarqueeStart) => {
      const container = containerRef.current;
      if (!container || endRef.current) {
        return;
      }
      const bounds = container.getBoundingClientRect();
      const start = { x: clientX, y: clientY };
      let selected = new Set<string>();

      const select = (ids: ReadonlySet<string>) => {
        reactFlow.setNodes((nodes) =>
          nodes.map((node) =>
            (node.selected === true) === ids.has(node.id)
              ? node
              : { ...node, selected: ids.has(node.id) }
          )
        );
      };

      const update = (current: { x: number; y: number }) => {
        const screen = rectFromPoints(start, current);
        const area = {
          ...screen,
          x: screen.x - bounds.left,
          y: screen.y - bounds.top,
        };
        setMarquee(area);
        // React Flow's own Shift-marquee test, from its core package: nodes
        // fully inside the rect (in container coordinates, with the store's
        // transform), plus any node not yet measured or currently being
        // dragged; hidden and unselectable nodes are skipped.
        const { nodeLookup, transform } = store.getState();
        const next = new Set(
          getNodesInside(nodeLookup, area, transform, false, true).map(
            (node) => node.id
          )
        );
        if (!areSetsEqual(next, selected)) {
          selected = next;
          select(next);
        }
      };

      const onMove = (event: PointerEvent) => {
        if (event.pointerId === pointerId) {
          update({ x: event.clientX, y: event.clientY });
        }
      };

      const end = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        endRef.current = null;
        setMarquee(null);
      };

      function onUp(event: PointerEvent) {
        if (event.pointerId !== pointerId) {
          return;
        }
        end();
        store.setState({ nodesSelectionActive: selected.size > 0 });
      }

      select(selected);
      reactFlow.setEdges((edges) =>
        edges.some((edge) => edge.selected)
          ? edges.map((edge) =>
              edge.selected ? { ...edge, selected: false } : edge
            )
          : edges
      );
      store.setState({ nodesSelectionActive: false });
      update(start);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
      endRef.current = end;
    },
    [containerRef, reactFlow, store]
  );

  return { marquee, startMarquee };
}
