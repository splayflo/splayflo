import { useStore as useNanoStore } from "@nanostores/react";
import { $wireBandPreview, readWireBands, WireBandGrip } from "@splayflo/uikit";
import { useReactFlow, useStore, ViewportPortal } from "@xyflow/react";
import { AnimatePresence } from "motion/react";
import * as React from "react";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import type {
  EdgeGeometry,
  Point,
} from "@/editor/components/FlowEditor/useEdgeSlice/types";
import { snapshotEdgeGeometry } from "@/editor/components/FlowEditor/useEdgeSlice/utils/snapshotEdgeGeometry";
import { isOverlayTarget } from "@/utils/isOverlayTarget/isOverlayTarget";
import { isTypingTarget } from "@/utils/isTypingTarget/isTypingTarget";
import { addWireBand } from "./addWireBand";
import { alignWireBand } from "./alignWireBand";
import { changeWireBand } from "./changeWireBand";
import { wireBandCrossings } from "./wireBandCrossings";

type Stroke = { from: Point; to: Point };
type Gesture = { pointer: number; start: Point; current: Point } & (
  | { kind: "draw"; geometry: EdgeGeometry }
  | { kind: "move"; id: string; origin: Point }
);

export function WireBands({
  containerRef,
  enabled,
  active,
  onToggle,
  onExit,
}: {
  containerRef: React.RefObject<HTMLDivElement | null>;
  enabled: boolean;
  active: boolean;
  onToggle: () => void;
  onExit: () => void;
}) {
  const flow = useReactFlow();
  const history = useCanvasHistory();
  const edges = useStore((state) => state.edges);
  const preview = useNanoStore($wireBandPreview);
  const [stroke, setStroke] = React.useState<Stroke | null>(null);
  const activeRef = React.useRef(active);
  activeRef.current = active;
  const bands = new Map<
    string,
    {
      id: string;
      x: number;
      y: number;
      top: number;
      bottom: number;
      count: number;
    }
  >();
  for (const edge of edges) {
    for (const band of readWireBands(edge.data?.wireBands, preview)) {
      const group = bands.get(band.id);
      if (group) {
        group.top = Math.min(group.top, band.offset);
        group.bottom = Math.max(group.bottom, band.offset);
        group.count += 1;
      } else {
        bands.set(band.id, {
          ...band,
          top: band.offset,
          bottom: band.offset,
          count: 1,
        });
      }
    }
  }

  React.useEffect(() => {
    const container = containerRef.current;
    if (!(container && enabled)) {
      return;
    }
    let gesture: Gesture | null = null;
    let releasedAt: Point | null = null;

    const bandElement = (target: EventTarget | null) =>
      target instanceof Element ? target.closest("[data-wire-band]") : null;
    const bandAt = (id: string) =>
      flow
        .getEdges()
        .flatMap((edge) => readWireBands(edge.data?.wireBands))
        .find((band) => band.id === id);
    const drawingSurface = (target: EventTarget | null) =>
      target instanceof Element &&
      container.contains(target) &&
      !target.closest(
        ".react-flow__node, .react-flow__panel, .nodrag, button, input, textarea, [role=dialog]"
      );
    const abort = () => {
      gesture = null;
      $wireBandPreview.set(null);
      setStroke(null);
    };
    const update = (event: PointerEvent) => {
      if (!gesture || gesture.pointer !== event.pointerId) {
        return;
      }
      gesture.current = flow.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      if (gesture.kind === "move") {
        $wireBandPreview.set({
          id: gesture.id,
          ...alignWireBand(
            flow.getEdges(),
            gesture.id,
            {
              x: gesture.origin.x + gesture.current.x - gesture.start.x,
              y: gesture.origin.y + gesture.current.y - gesture.start.y,
            },
            8 / flow.getZoom()
          ),
        });
      } else {
        setStroke({ from: gesture.start, to: gesture.current });
      }
    };
    const down = (event: PointerEvent) => {
      releasedAt = null;
      if (gesture) {
        if (gesture.pointer !== event.pointerId) {
          abort();
        }
        return;
      }
      if (event.button !== 0 || !event.isPrimary) {
        return;
      }
      const element = bandElement(event.target);
      const id = element?.getAttribute("data-wire-band");
      const band = id ? bandAt(id) : undefined;
      if (!(band || (activeRef.current && drawingSurface(event.target)))) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const point = flow.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      if (band) {
        if (element instanceof SVGElement) {
          element.focus();
        }
        gesture = {
          kind: "move",
          pointer: event.pointerId,
          start: point,
          current: point,
          id: band.id,
          origin: { x: band.x, y: band.y },
        };
      } else {
        gesture = {
          kind: "draw",
          pointer: event.pointerId,
          start: point,
          current: point,
          geometry: snapshotEdgeGeometry(container),
        };
        setStroke({ from: point, to: point });
      }
    };
    const up = (event: PointerEvent) => {
      if (!gesture || gesture.pointer !== event.pointerId) {
        return;
      }
      update(event);
      const done = gesture;
      releasedAt = { x: event.clientX, y: event.clientY };
      if (done.kind === "draw") {
        const hits = wireBandCrossings(done.geometry, done.start, done.current);
        if (hits.length) {
          const id = crypto.randomUUID();
          history.record("Band wires", () =>
            flow.setEdges((current) =>
              addWireBand(current, hits, done.geometry, id)
            )
          );
        }
      } else {
        const position = $wireBandPreview.get();
        if (
          position &&
          (position.x !== done.origin.x || position.y !== done.origin.y)
        ) {
          history.record("Move wire band", () =>
            flow.setEdges((current) =>
              changeWireBand(current, done.id, { x: position.x, y: position.y })
            )
          );
        }
      }
      abort();
    };
    const cancel = (event: PointerEvent) => {
      if (gesture?.pointer === event.pointerId) {
        abort();
      }
    };
    const mouseDown = (event: MouseEvent) => {
      if (
        event.button === 0 &&
        (bandElement(event.target) ||
          (activeRef.current && drawingSurface(event.target)))
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const touchMove = (event: TouchEvent) => {
      if (gesture) {
        event.stopPropagation();
        if (event.cancelable) {
          event.preventDefault();
        }
      }
    };
    const release = (id: string) =>
      history.record("Release wire band", () =>
        flow.setEdges((current) => changeWireBand(current, id, null))
      );
    const doubleClick = (event: MouseEvent) => {
      const id = bandElement(event.target)?.getAttribute("data-wire-band");
      if (id) {
        event.preventDefault();
        event.stopPropagation();
        release(id);
      }
    };
    const click = (event: MouseEvent) => {
      if (releasedAt?.x === event.clientX && releasedAt.y === event.clientY) {
        event.preventDefault();
        event.stopPropagation();
        releasedAt = null;
      }
    };
    const key = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target) || isOverlayTarget(event.target)) {
        return;
      }
      if (event.key === "Escape") {
        abort();
        onExit();
        return;
      }
      if (
        event.key.toLowerCase() === "b" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.repeat
      ) {
        event.preventDefault();
        abort();
        onToggle();
        return;
      }
      const id = bandElement(event.target)?.getAttribute("data-wire-band");
      const band = id ? bandAt(id) : undefined;
      if (!band) {
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        event.stopPropagation();
        abort();
        release(band.id);
      } else if (
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
      ) {
        event.preventDefault();
        event.stopPropagation();
        const step = event.shiftKey ? 10 : 1;
        const x =
          band.x +
          (event.key === "ArrowLeft"
            ? -step
            : event.key === "ArrowRight"
              ? step
              : 0);
        const y =
          band.y +
          (event.key === "ArrowUp"
            ? -step
            : event.key === "ArrowDown"
              ? step
              : 0);
        history.record(
          "Move wire band",
          () =>
            flow.setEdges((current) =>
              changeWireBand(current, band.id, { x, y })
            ),
          { coalesceKey: `wire-band:${band.id}` }
        );
      }
    };
    const contextMenu = (event: Event) => {
      if (gesture) {
        event.preventDefault();
      }
    };
    container.addEventListener("pointerdown", down, true);
    container.addEventListener("mousedown", mouseDown, true);
    container.addEventListener("touchmove", touchMove, {
      capture: true,
      passive: false,
    });
    container.addEventListener("dblclick", doubleClick, true);
    container.addEventListener("click", click, true);
    container.addEventListener("contextmenu", contextMenu, true);
    window.addEventListener("pointermove", update);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("blur", abort);
    document.addEventListener("keydown", key, true);
    return () => {
      container.removeEventListener("pointerdown", down, true);
      container.removeEventListener("mousedown", mouseDown, true);
      container.removeEventListener("touchmove", touchMove, true);
      container.removeEventListener("dblclick", doubleClick, true);
      container.removeEventListener("click", click, true);
      container.removeEventListener("contextmenu", contextMenu, true);
      window.removeEventListener("pointermove", update);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("blur", abort);
      document.removeEventListener("keydown", key, true);
      abort();
    };
  }, [containerRef, enabled, flow, history, onToggle, onExit]);

  return (
    <ViewportPortal>
      <svg
        aria-label="Wire bands"
        className="pointer-events-none absolute top-0 left-0 overflow-visible text-muted-foreground"
        height={1}
        width={1}
      >
        <title>Wire bands</title>
        <AnimatePresence initial={false}>
          {[...bands.values()].map((band) => (
            <WireBandGrip {...band} key={band.id} readOnly={!enabled} />
          ))}
        </AnimatePresence>
        {stroke ? (
          <path
            className="fill-none stroke-[1.5] stroke-primary [stroke-dasharray:5_4]"
            d={`M ${stroke.from.x} ${stroke.from.y} L ${stroke.to.x} ${stroke.to.y}`}
          />
        ) : null}
      </svg>
    </ViewportPortal>
  );
}
