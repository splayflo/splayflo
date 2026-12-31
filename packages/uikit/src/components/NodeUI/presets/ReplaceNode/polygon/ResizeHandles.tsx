import { type PointerEvent, useEffect, useLayoutEffect, useRef } from "react";
import {
  KEY_ESCAPE,
  REGION_KEY_MOVES,
} from "@/components/NodeUI/presets/ReplaceNode/constants";
import { transformRegion } from "@/components/NodeUI/presets/ReplaceNode/transformRegion";
import type {
  Point,
  Region,
  ReplaceSourceImage,
} from "@/components/NodeUI/presets/ReplaceNode/types";
import { RESIZE_HANDLES } from "./constants";
import { holdSelectionCursor } from "./holdSelectionCursor";

type Props = {
  region: Region;
  source: ReplaceSourceImage;
  scale: number;
  onBegin: () => boolean;
  onChange: (region: Region) => void;
  onEnd: (canceled: boolean) => void;
};

/** Bounds change while the polygon's normalized vertices remain untouched. */
export function ResizeHandles({
  region,
  source,
  scale,
  onBegin,
  onChange,
  onEnd,
}: Props) {
  const root = useRef<SVGGElement>(null);
  const held = useRef<{
    region: Region;
    anchor: (typeof RESIZE_HANDLES)[number];
    start: Point;
    pointerId: number;
    releaseCursor: () => void;
  } | null>(null);
  const local = (event: { clientX: number; clientY: number }) => {
    const matrix = root.current?.getScreenCTM();
    return matrix
      ? new DOMPoint(event.clientX, event.clientY).matrixTransform(
          matrix.inverse()
        )
      : null;
  };
  const end = (canceled: boolean, event?: PointerEvent<SVGElement>) => {
    const drag = held.current;
    if (!drag || (event && drag.pointerId !== event.pointerId)) {
      return;
    }
    held.current = null;
    drag.releaseCursor();
    onEnd(canceled);
    if (root.current?.hasPointerCapture(drag.pointerId)) {
      root.current.releasePointerCapture(drag.pointerId);
    }
  };
  useEffect(() => {
    const cancel = () => end(true);
    window.addEventListener("blur", cancel);
    return () => window.removeEventListener("blur", cancel);
  });
  useLayoutEffect(() => () => end(true), []);
  const coarse = window.matchMedia("(pointer:coarse)").matches;
  const hit = (coarse ? 44 : 28) / scale;
  const visible = (coarse ? 12 : 8) / scale;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: SVG geometry controls route captured pointer gestures and Escape.
    <g
      data-resize-editor={region.id}
      onKeyDown={(event) => {
        if (event.key === KEY_ESCAPE && held.current) {
          event.preventDefault();
          event.stopPropagation();
          end(true);
        }
      }}
      onLostPointerCapture={(event) => end(true, event)}
      onPointerCancel={(event) => end(true, event)}
      onPointerMove={(event) => {
        const drag = held.current,
          point = local(event);
        if (!(drag && point) || drag.pointerId !== event.pointerId) {
          return;
        }
        event.stopPropagation();
        const delta = { x: point.x - drag.start.x, y: point.y - drag.start.y };
        if (delta.x || delta.y) {
          onChange(transformRegion(drag.region, delta, source, drag.anchor));
        }
      }}
      onPointerUp={(event) => {
        event.stopPropagation();
        end(false, event);
      }}
      ref={root}
    >
      <rect
        className="selection-bounds"
        height={region.height}
        strokeDasharray={`${4 / scale} ${3 / scale}`}
        strokeWidth={1 / scale}
        width={region.width}
        x={region.x}
        y={region.y}
      />
      {RESIZE_HANDLES.map((anchor) => {
        const x = region.x + region.width * anchor.x,
          y = region.y + region.height * anchor.y;
        return (
          // biome-ignore lint/a11y/useSemanticElements: SVG resize handles are keyboard-accessible controls in image coordinates.
          <g
            aria-label={`Resize ${region.name} from ${anchor.label}`}
            data-resize-cursor={anchor.cursor}
            data-resize-handle={anchor.id}
            key={anchor.id}
            onKeyDown={(event) => {
              const move = REGION_KEY_MOVES.find(
                (direction) => direction.key === event.key
              );
              if (!move) {
                return;
              }
              event.preventDefault();
              event.stopPropagation();
              if (held.current) {
                return;
              }
              const step = event.shiftKey ? 10 : 1;
              onChange(
                transformRegion(
                  region,
                  { x: move.x * step, y: move.y * step },
                  source,
                  anchor
                )
              );
            }}
            onPointerDown={(event) => {
              if (event.button !== 0 || held.current) {
                return;
              }
              const point = local(event);
              if (!point) {
                return;
              }
              event.preventDefault();
              event.stopPropagation();
              if (!onBegin()) {
                return;
              }
              held.current = {
                region,
                anchor,
                start: point,
                pointerId: event.pointerId,
                releaseCursor: holdSelectionCursor(
                  event.currentTarget.ownerDocument,
                  anchor.cursor
                ),
              };
              event.currentTarget.focus({ preventScroll: true });
              root.current?.setPointerCapture(event.pointerId);
            }}
            role="button"
            tabIndex={0}
          >
            <rect
              className="polygon-point-hit"
              height={hit}
              width={hit}
              x={x - hit / 2}
              y={y - hit / 2}
            />
            <rect
              className="proposed-point"
              height={visible}
              rx={0.5 / scale}
              strokeWidth={2 / scale}
              width={visible}
              x={x - visible / 2}
              y={y - visible / 2}
            />
          </g>
        );
      })}
    </g>
  );
}
