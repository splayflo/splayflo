import type { FlowEdgeData } from "@splayflo/uikit";
import type { Edge, Node } from "@xyflow/react";
import { useReactFlow } from "@xyflow/react";
import * as React from "react";
import { SLICE_MIN_POINT_DISTANCE } from "./constants";
import type { EdgeGeometry, Point, SliceViewport } from "./types";
import { appendPolylinePoint } from "./utils/appendPolylinePoint";
import { collectSegmentHits } from "./utils/collectSegmentHits";
import { containerPointToFlow } from "./utils/containerPointToFlow";
import { snapshotEdgeGeometry } from "./utils/snapshotEdgeGeometry";
import { startsWireCut } from "./utils/startsWireCut";

export type SliceGesture = { points: Point[] };

type ActiveGesture = {
  pointerId: number;
  pointerType: string;
  geometry: EdgeGeometry;
  origin: { left: number; top: number };
  viewport: SliceViewport;
  points: Point[];
  crossed: Set<string>;
};

/**
 * A drag that cuts wires: the drag draws a cut line, crossed edges get
 * data.sliceMarked, releasing the pointer deletes them, Escape aborts. Which
 * presses start one is `startsWireCut`'s: Alt (Option) with the mouse, any
 * pointer while the scissors are on, and a pen's tip or eraser end. A press
 * on a wire marks that wire at once: a line drawn from it never crosses it.
 *
 * With Alt, releasing Alt also deletes. Alt-release commits (not aborts)
 * because fingers leave Alt and the button near-simultaneously — an abort
 * there races the pointerup and silently swallows the cut.
 *
 * A finger or a pen also moves d3-zoom, which pans on touch events and
 * already has the touchstart; so while one cuts, its touchmoves are stopped
 * at the container (capture phase), as the touch marquee does. A second
 * finger ends the cut and is left to d3-zoom: it is a pinch.
 *
 * While `enabled` is false (the tab only reads the canvas, D3) nothing starts
 * a cut.
 */
export function useEdgeSlice(
  containerRef: React.RefObject<HTMLDivElement | null>,
  enabled: boolean,
  scissors: boolean
): { slice: SliceGesture | null } {
  const reactFlow = useReactFlow<Node, Edge<FlowEdgeData>>();
  const [slice, setSlice] = React.useState<SliceGesture | null>(null);
  // Read inside the listeners, so a change does not re-run the effect.
  const enabledRef = React.useRef(enabled);
  enabledRef.current = enabled;
  const scissorsRef = React.useRef(scissors);
  scissorsRef.current = scissors;

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    let gesture: ActiveGesture | null = null;

    const markEdges = (ids: ReadonlySet<string>, marked: boolean) => {
      if (ids.size === 0) {
        return;
      }
      reactFlow.setEdges((edges) =>
        edges.map((edge) =>
          ids.has(edge.id)
            ? { ...edge, data: { ...edge.data, sliceMarked: marked } }
            : edge
        )
      );
    };

    const stopGesture = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp);
      gesture = null;
      setSlice(null);
    };

    const abortGesture = () => {
      if (gesture) {
        markEdges(gesture.crossed, false);
      }
      stopGesture();
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!gesture || event.pointerId !== gesture.pointerId) {
        return;
      }
      const point = {
        x: event.clientX - gesture.origin.left,
        y: event.clientY - gesture.origin.top,
      };
      const previous = gesture.points.at(-1);
      const next = appendPolylinePoint(
        gesture.points,
        point,
        SLICE_MIN_POINT_DISTANCE
      );
      if (next === gesture.points || !previous) {
        return;
      }
      gesture.points = next;
      const hits = collectSegmentHits(
        gesture.geometry,
        containerPointToFlow(previous, gesture.viewport),
        containerPointToFlow(point, gesture.viewport)
      );
      const freshHits = hits.filter((id) => !gesture?.crossed.has(id));
      if (freshHits.length > 0) {
        for (const id of freshHits) {
          gesture.crossed.add(id);
        }
        markEdges(new Set(freshHits), true);
      }
      setSlice({ points: gesture.points });
    };

    const commitGesture = () => {
      if (!gesture) {
        return;
      }
      const crossed = [...gesture.crossed];
      if (crossed.length > 0) {
        // biome-ignore lint/complexity/noVoid: fire-and-forget React Flow deletion
        void reactFlow.deleteElements({
          edges: crossed.map((id) => ({ id })),
        });
      }
      stopGesture();
    };

    const onPointerUp = (event: PointerEvent) => {
      if (gesture && event.pointerId === gesture.pointerId) {
        commitGesture();
      }
    };

    const onPointerCancel = (event: PointerEvent) => {
      if (gesture && event.pointerId === gesture.pointerId) {
        abortGesture();
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        abortGesture();
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === "Alt") {
        commitGesture();
      }
    };

    const beginGesture = (event: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const pressedEdgeId =
        event.target instanceof Element
          ? event.target.closest(".react-flow__edge")?.getAttribute("data-id")
          : null;
      const crossed = new Set(pressedEdgeId ? [pressedEdgeId] : []);
      gesture = {
        pointerId: event.pointerId,
        pointerType: event.pointerType,
        geometry: snapshotEdgeGeometry(container),
        origin: { left: rect.left, top: rect.top },
        viewport: reactFlow.getViewport(),
        points: [{ x: event.clientX - rect.left, y: event.clientY - rect.top }],
        crossed,
      };
      markEdges(crossed, true);
      setSlice({ points: gesture.points });
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
      window.addEventListener("pointercancel", onPointerCancel);
      window.addEventListener("keydown", onKeyDown, true);
      window.addEventListener("keyup", onKeyUp);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (!enabledRef.current) {
        return;
      }
      if (gesture) {
        if (event.pointerId !== gesture.pointerId) {
          abortGesture();
        }
        return;
      }
      if (!startsWireCut(event.target, event, scissorsRef.current)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      beginGesture(event);
    };

    // React Flow pans via d3-zoom, which listens for mousedown; block it for
    // a press that cuts, so the cut owns the drag instead of panning.
    const onMouseDown = (event: MouseEvent) => {
      if (!enabledRef.current) {
        return;
      }
      const cuts = startsWireCut(
        event.target,
        {
          pointerType: "mouse",
          button: event.button,
          altKey: event.altKey,
          isPrimary: true,
        },
        scissorsRef.current
      );
      if (!cuts) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!gesture || gesture.pointerType === "mouse") {
        return;
      }
      event.stopPropagation();
      if (event.cancelable) {
        event.preventDefault();
      }
    };

    // Chrome turns a finger held still into a `contextmenu` event, and its
    // menu would take the pointer away from the cut.
    const onContextMenu = (event: Event) => {
      if (gesture) {
        event.preventDefault();
      }
    };

    container.addEventListener("pointerdown", onPointerDown, true);
    container.addEventListener("mousedown", onMouseDown, true);
    container.addEventListener("touchmove", onTouchMove, {
      capture: true,
      passive: false,
    });
    container.addEventListener("contextmenu", onContextMenu, true);
    return () => {
      container.removeEventListener("pointerdown", onPointerDown, true);
      container.removeEventListener("mousedown", onMouseDown, true);
      container.removeEventListener("touchmove", onTouchMove, true);
      container.removeEventListener("contextmenu", onContextMenu, true);
      abortGesture();
    };
  }, [containerRef, reactFlow]);

  return { slice };
}
