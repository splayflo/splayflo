import {
  type Dimensions,
  type Rect,
  useNodeId,
  useStore,
  useStoreApi,
} from "@xyflow/react";
import * as React from "react";
import { NODE_RESIZE_CONTROL_LAYER_CLASS } from "@/components/NodeUI/Node/Node.tokens";
import { cn } from "@/utils/cn";
import { type MediaCorner, resizeMediaCorner } from "./resizeMediaCorner";

const corners: MediaCorner[] = [
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
];

type Gesture = {
  pointerId: number;
  clientX: number;
  clientY: number;
  zoom: number;
  start: Rect;
  header: number;
  corner: MediaCorner;
  last?: Rect;
};

// React Flow's keepAspectRatio locks the entire node, including its header.
// Keep its change events and handle geometry, but size the preview separately.
export function MediaResizeCorners({
  ratio,
  minPreview,
  headerRef,
  onResize,
  onEnd,
}: {
  ratio: number;
  minPreview: number;
  headerRef: React.RefObject<HTMLElement | null>;
  onResize: () => void;
  onEnd: (size: Dimensions) => void;
}) {
  const id = useNodeId();
  const store = useStoreApi();
  const scale = useStore((state) => Math.max(1, 1 / state.transform[2]));
  const gesture = React.useRef<Gesture | null>(null);

  function begin(
    event: React.PointerEvent<HTMLDivElement>,
    corner: MediaCorner
  ) {
    const { nodeLookup, transform } = store.getState();
    const node = id && nodeLookup.get(id);
    const header = headerRef.current?.offsetHeight;
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      !node ||
      !header ||
      !node.measured.width ||
      !node.measured.height
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      zoom: transform[2],
      header,
      corner,
      start: {
        ...node.position,
        width: node.measured.width,
        height: node.measured.height,
      },
    };
  }

  function move(event: React.PointerEvent<HTMLDivElement>) {
    const drag = gesture.current;
    if (!(id && drag) || drag.pointerId !== event.pointerId) {
      return;
    }
    const delta = {
      x: (event.clientX - drag.clientX) / drag.zoom,
      y: (event.clientY - drag.clientY) / drag.zoom,
    };
    const next = resizeMediaCorner(
      drag.start,
      drag.corner,
      delta,
      ratio,
      drag.header,
      minPreview
    );
    const previous = drag.last ?? drag.start;
    if (previous.width === next.width && previous.height === next.height) {
      return;
    }
    if (!drag.last) {
      onResize();
    }
    drag.last = next;
    store.getState().triggerNodeChanges([
      { id, type: "position", position: { x: next.x, y: next.y } },
      {
        id,
        type: "dimensions",
        dimensions: { width: next.width, height: next.height },
        resizing: true,
        setAttributes: true,
      },
    ]);
  }

  function finish(event: React.PointerEvent<HTMLDivElement>) {
    const drag = gesture.current;
    if (!(id && drag) || drag.pointerId !== event.pointerId) {
      return;
    }
    gesture.current = null;
    if (drag.last) {
      const { width, height } = drag.last;
      store.getState().triggerNodeChanges([
        {
          id,
          type: "dimensions",
          dimensions: { width, height },
          resizing: false,
        },
      ]);
      onEnd({ width, height });
    }
  }

  return corners.map((corner) => (
    <div
      aria-hidden
      className={cn(
        "react-flow__resize-control nodrag nopan handle touch-none",
        corner.replace("-", " "),
        NODE_RESIZE_CONTROL_LAYER_CLASS
      )}
      key={corner}
      onLostPointerCapture={finish}
      onPointerCancel={finish}
      onPointerDown={(event) => begin(event, corner)}
      onPointerMove={move}
      onPointerUp={finish}
      style={{ scale }}
    />
  ));
}
