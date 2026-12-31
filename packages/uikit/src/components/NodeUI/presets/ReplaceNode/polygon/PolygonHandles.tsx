import { AnimatePresence, motion, useIsPresent } from "motion/react";
import {
  type PointerEvent,
  type RefObject,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  KEY_ENTER,
  KEY_ESCAPE,
  KEY_SPACE,
  REGION_DELETE_KEYS,
  REGION_KEY_MOVES,
} from "@/components/NodeUI/presets/ReplaceNode/constants";
import type { Point } from "@/components/NodeUI/presets/ReplaceNode/types";
import { Minus, Plus } from "@/icons";
import { MOTION_PATTERNS, useMotionReduced } from "@/motion";
import {
  ALT,
  EDGE,
  NEXT_POINT,
  NO_TARGET,
  PREVIOUS_POINT,
  TOUCH,
  VERTEX,
} from "./constants";
import { holdSelectionCursor } from "./holdSelectionCursor";
import { pointActionPosition } from "./pointActionPosition";
import { polygonTarget } from "./polygonTarget";
import { validPolygon } from "./validPolygon";

type HoverInput = {
  clientX: number;
  clientY: number;
  pointerType: string;
  altKey: boolean;
};
export type PolygonControl = {
  hover: (event: HoverInput | null) => void;
  press: (event: PointerEvent<SVGElement>) => boolean;
  start: (event: PointerEvent<SVGElement>, index: number) => void;
};
type Props = {
  bounds: { left: number; top: number; right: number; bottom: number };
  control: RefObject<PolygonControl | null>;
  actionLayer: SVGGElement | null;
  id: string;
  name: string;
  points: readonly Point[];
  scale: number;
  overlayScale: number;
  onChange: (points: readonly Point[]) => void;
  onBegin: (kind: "move" | "remove") => boolean;
  onHoverChange: (kind: "point" | "remove" | "edge" | null) => void;
  onEnd: (canceled: boolean) => void;
};
function PointActionPresence({ children }: { children: React.ReactNode }) {
  const present = useIsPresent(),
    reduced = useMotionReduced();
  return (
    <motion.g
      {...MOTION_PATTERNS.popover}
      aria-hidden={!present}
      data-leaving={!present || undefined}
      initial={reduced ? false : MOTION_PATTERNS.popover.initial}
      ref={(el) => {
        el?.toggleAttribute("inert", !present);
      }}
    >
      {children}
    </motion.g>
  );
}
export function PolygonHandles({
  name,
  control,
  actionLayer,
  bounds,
  id,
  points,
  scale,
  overlayScale,
  onChange,
  onBegin,
  onHoverChange,
  onEnd,
}: Props) {
  const [dragging, setDragging] = useState(false);
  const [tabPoint, setTabPoint] = useState(0);
  const [selected, select] = useState<number | null>(null),
    [hover, setHover] = useState<{
      index: number;
      x: number;
      y: number;
    } | null>(null);
  const hoverVertex = useRef<number | null>(null),
    lastHover = useRef<HoverInput | null>(null);
  const [removeHover, setRemoveHover] = useState<number | null>(null);
  const root = useRef<SVGGElement>(null),
    quiet = useRef<Point | null>(null),
    latest = useRef(points);
  latest.current = points;
  const reduced = useMotionReduced();
  const pointHit =
    (window.matchMedia("(pointer:coarse)").matches ? 44 : 28) / scale;
  const held = useRef<{
    index: number;
    pointerId: number;
    remove: boolean;
    start: Point;
    releaseCursor: () => void;
  } | null>(null);
  const local = (event: { clientX: number; clientY: number }) => {
    const svg = root.current?.ownerSVGElement,
      m = svg?.getScreenCTM();
    return m
      ? new DOMPoint(event.clientX, event.clientY).matrixTransform(m.inverse())
      : { x: 0, y: 0 };
  };
  const nearest = (p: Point) => {
    let index = 0,
      distance = Number.POSITIVE_INFINITY;
    points.forEach((v, i) => {
      const d = Math.hypot(p.x - v.x, p.y - v.y);
      if (d < distance) {
        distance = d;
        index = i;
      }
    });
    return { index, distance };
  };
  const edgeAt = (p: Point) => {
    let best = {
      index: 1,
      x: points[0].x,
      y: points[0].y,
      distance: Number.POSITIVE_INFINITY,
    };
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length],
        dx = b.x - a.x,
        dy = b.y - a.y,
        t = Math.max(
          0,
          Math.min(
            1,
            ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)
          )
        ),
        x = a.x + t * dx,
        y = a.y + t * dy,
        distance = Math.hypot(x - p.x, y - p.y);
      if (distance < best.distance) {
        best = { index: i + 1, x, y, distance };
      }
    });
    return best;
  };
  const quietAt = (index: number) => {
    const point = latest.current[index],
      m = root.current?.ownerSVGElement?.getScreenCTM();
    if (point && m) {
      const p = new DOMPoint(point.x, point.y).matrixTransform(m);
      quiet.current = { x: p.x, y: p.y };
    }
  };
  useEffect(() => {
    const moved = (event: { clientX: number; clientY: number }) => {
      const q = quiet.current;
      if (q && Math.hypot(event.clientX - q.x, event.clientY - q.y) > 24) {
        quiet.current = null;
      }
    };
    window.addEventListener("pointermove", moved);
    return () => window.removeEventListener("pointermove", moved);
  }, []);

  const actionCache = useRef<{
    index: number;
    x: number;
    y: number;
    scale: number;
    position: Point;
  } | null>(null);
  const actionFor = (index: number) => {
    const point = points[index],
      cached = actionCache.current;
    if (
      cached &&
      cached.index === index &&
      cached.x === point.x &&
      cached.y === point.y &&
      cached.scale === scale
    ) {
      return cached.position;
    }
    const matrix = root.current?.getScreenCTM()?.inverse();
    const blockers = Array.from(
      root.current
        ?.closest("[data-replace-source-stage]")
        ?.querySelectorAll(
          '[data-area-pin],button[aria-label="Expand source image"],button[aria-label="Collapse source image"]'
        ) ?? []
    ).map((element) => {
      const r = element.getBoundingClientRect(),
        a = matrix
          ? new DOMPoint(r.left, r.top).matrixTransform(matrix)
          : { x: r.left, y: r.top },
        b = matrix
          ? new DOMPoint(r.right, r.bottom).matrixTransform(matrix)
          : { x: r.right, y: r.bottom };
      return { left: a.x, top: a.y, right: b.x, bottom: b.y };
    });
    const position = pointActionPosition(
      point,
      bounds,
      blockers,
      scale,
      window.matchMedia("(pointer:coarse)").matches
    );
    actionCache.current = { index, x: point.x, y: point.y, scale, position };
    return position;
  };

  const feedbackIndex = removeHover;
  const action =
    selected !== null && points[selected] ? actionFor(selected) : null;

  const end = (canceled: boolean, event?: PointerEvent<SVGElement>) => {
    const drag = held.current;
    if (!drag || (event && event.pointerId !== drag.pointerId)) {
      return;
    }
    held.current = null;
    drag.releaseCursor();
    hoverVertex.current = null;
    setRemoveHover(null);
    onHoverChange(null);
    setDragging(false);
    const remove =
      drag.remove &&
      Boolean(
        event &&
          Math.hypot(
            event.clientX - drag.start.x,
            event.clientY - drag.start.y
          ) <= 8
      );
    if (!canceled && remove) {
      const next = latest.current.filter((_, i) => i !== drag.index);
      if (validPolygon(next)) {
        onChange(next);
        select(null);
        if (event) {
          quiet.current = { x: event.clientX, y: event.clientY };
        }
      }
    }
    setHover(null);
    onEnd(canceled);
    if (root.current?.hasPointerCapture(drag.pointerId)) {
      root.current.releasePointerCapture(drag.pointerId);
    }
  };
  const start = (
    event: PointerEvent<SVGElement>,
    initialIndex: number,
    inserted = false,
    removeRequested = false
  ) => {
    let index = initialIndex,
      remove = removeRequested;
    if (event.button !== 0 || held.current) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const p = local(event),
      closest = nearest(p);
    const modifierRemove = event.altKey && !inserted && !removeRequested;
    remove = remove || modifierRemove;
    if (modifierRemove && !validPolygon(points.filter((_, i) => i !== index))) {
      return;
    }
    if (
      remove &&
      !modifierRemove &&
      closest.distance <
        Math.hypot(p.x - actionFor(index).x, p.y - actionFor(index).y)
    ) {
      index = closest.index;
      remove = false;
    }
    if (!onBegin(remove ? "remove" : "move")) {
      return;
    }
    if (inserted) {
      const next = [...points];
      const edge = edgeAt(p);
      index = edge.index;
      next.splice(index, 0, { x: edge.x, y: edge.y });
      if (!validPolygon(next)) {
        onEnd(true);
        return;
      }
      onChange(next);
      latest.current = next;
    }
    held.current = {
      index,
      pointerId: event.pointerId,
      remove,
      start: { x: event.clientX, y: event.clientY },
      releaseCursor: holdSelectionCursor(
        event.currentTarget.ownerDocument,
        remove ? "pointer" : "grabbing"
      ),
    };
    setDragging(!remove);
    select(index);
    setHover(null);
    root.current?.setPointerCapture(event.pointerId);
    root.current?.focus({ preventScroll: true });
  };
  const hoverAt = (event: HoverInput | null) => {
    if (held.current) {
      return;
    }
    lastHover.current = event;
    if (!event) {
      hoverVertex.current = null;
      setRemoveHover(null);
      setHover(null);
      onHoverChange(null);
      return;
    }
    const target = polygonTarget(
      points,
      local(event),
      scale,
      event.pointerType === TOUCH,
      hoverVertex.current
    );
    hoverVertex.current = target.kind === VERTEX ? target.index : null;
    const removing =
      target.kind === VERTEX &&
      event.altKey &&
      validPolygon(points.filter((_, i) => i !== target.index));
    setRemoveHover(removing && target.kind === VERTEX ? target.index : null);
    onHoverChange(
      target.kind === VERTEX
        ? removing
          ? "remove"
          : "point"
        : target.kind === EDGE && !event.altKey
          ? "edge"
          : null
    );
    setHover(
      target.kind === EDGE && !event.altKey && event.pointerType !== TOUCH
        ? { index: target.index, x: target.x, y: target.y }
        : null
    );
  };
  const press = (event: PointerEvent<SVGElement>) => {
    if (
      event.button !== 0 ||
      (event.target instanceof Element &&
        event.target.closest("[data-remove-point]"))
    ) {
      return false;
    }
    const target = polygonTarget(
      points,
      local(event),
      scale,
      event.pointerType === TOUCH,
      hoverVertex.current
    );
    if (target.kind === NO_TARGET) {
      return false;
    }
    event.preventDefault();
    event.stopPropagation();
    if (target.kind === VERTEX) {
      start(event, target.index);
      return true;
    }
    if (event.altKey) {
      return true;
    }
    const q = quiet.current;
    if (q && Math.hypot(event.clientX - q.x, event.clientY - q.y) < 24) {
      return true;
    }
    quiet.current = null;
    start(event, target.index + 1, true);
    return true;
  };
  useImperativeHandle(control, () => ({ start, hover: hoverAt, press }));
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === ALT && lastHover.current) {
        hoverAt({ ...lastHover.current, altKey: event.altKey });
      }
    };
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
    };
  });
  useLayoutEffect(
    () => () => {
      onHoverChange(null);
      if (held.current) {
        held.current.releaseCursor();
        held.current = null;
        onEnd(true);
      }
    },
    []
  );

  useEffect(() => {
    const cancel = () => end(true);
    window.addEventListener("blur", cancel);
    return () => window.removeEventListener("blur", cancel);
  });
  useEffect(() => {
    if (selected !== null && selected >= points.length) {
      select(null);
    }
  }, [points.length, selected]);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: The SVG group routes editing shortcuts for its keyboard-accessible point controls.
    <g
      aria-description="Use brackets to change points, arrows to nudge, and Shift with arrows for a larger step."
      aria-label={`Edit ${name} polygon points`}
      className="outline-none"
      data-dragging={dragging || undefined}
      data-polygon-editor={id}
      onBlur={(event) => {
        if (
          event.relatedTarget instanceof Element &&
          event.relatedTarget
            .closest("[data-remove-point]")
            ?.getAttribute("data-area-id") === id
        ) {
          return;
        }
        if (
          !(
            event.relatedTarget instanceof Node &&
            event.currentTarget.contains(event.relatedTarget)
          )
        ) {
          select(null);
        }
      }}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === KEY_ESCAPE && held.current) {
          event.preventDefault();
          event.stopPropagation();
          end(true);
        } else if (REGION_DELETE_KEYS.includes(event.key)) {
          if (held.current) {
            event.preventDefault();
            event.stopPropagation();
            return;
          }
          event.preventDefault();
          event.stopPropagation();
          const focused =
            event.target instanceof Element
              ? event.target
                  .closest("[data-polygon-point]")
                  ?.getAttribute("data-polygon-point")
              : null;
          const index = focused != null ? Number(focused) : selected;
          if (index !== null) {
            const next = points.filter((_, i) => i !== index);
            if (validPolygon(next)) {
              quietAt(index);
              onChange(next);
              select(null);
              setHover(null);
            }
          }
        }
      }}
      onLostPointerCapture={(event) => {
        if (held.current?.pointerId === event.pointerId) {
          end(true, event);
        }
      }}
      onPointerCancel={(event) => end(true, event)}
      onPointerMove={(event) => {
        const drag = held.current;
        if (!drag || event.pointerId !== drag.pointerId) {
          return;
        }
        event.stopPropagation();
        if (drag.remove) {
          return;
        }
        const p = local(event),
          next = [...latest.current];
        next[drag.index] = {
          x: Math.max(bounds.left, Math.min(bounds.right, p.x)),
          y: Math.max(bounds.top, Math.min(bounds.bottom, p.y)),
        };
        if (validPolygon(next)) {
          onChange(next);
          latest.current = next;
        }
      }}
      onPointerUp={(event) => {
        event.stopPropagation();
        end(false, event);
      }}
      ref={root}
      tabIndex={-1}
    >
      {points.map((a, i) => {
        const b = points[(i + 1) % points.length];
        return (
          <path
            className="polygon-edge-hit"
            d={`M${a.x},${a.y}L${b.x},${b.y}`}
            data-polygon-edge={i}
            // biome-ignore lint/suspicious/noArrayIndexKey: this hit area follows its edge slot while coordinates change.
            key={`edge${i}`}
            strokeWidth={8 / scale}
          />
        );
      })}
      {points.map((p, i) => (
        // biome-ignore lint/a11y/useSemanticElements: SVG point controls cannot contain native HTML buttons.
        <g
          aria-label={`${name}, point ${i + 1} of ${points.length}`}
          aria-pressed={selected === i}
          data-polygon-point={i}
          // biome-ignore lint/suspicious/noArrayIndexKey: keep the focused handle mounted as its coordinates change.
          key={`point${i}`}
          onFocus={() => {
            select(i);
            setTabPoint(i);
          }}
          onKeyDown={(event) => {
            if (event.key === PREVIOUS_POINT || event.key === NEXT_POINT) {
              event.preventDefault();
              const index =
                (i + points.length + (event.key === PREVIOUS_POINT ? -1 : 1)) %
                points.length;
              root.current
                ?.querySelector<SVGElement>(`[data-polygon-point="${index}"]`)
                ?.focus();
              return;
            }
            const direction = REGION_KEY_MOVES.find(
              (move) => move.key === event.key
            );
            if (direction) {
              event.preventDefault();
              event.stopPropagation();
              const step = event.shiftKey ? 10 : 1;
              const next = points.map((point, index) =>
                index !== i
                  ? point
                  : {
                      x: Math.min(
                        bounds.right,
                        Math.max(bounds.left, point.x + direction.x * step)
                      ),
                      y: Math.min(
                        bounds.bottom,
                        Math.max(bounds.top, point.y + direction.y * step)
                      ),
                    }
              );
              if (validPolygon(next)) {
                onChange(next);
              }
              return;
            }
            if (event.key === KEY_ENTER || event.key === KEY_SPACE) {
              event.preventDefault();
              select(i);
            }
          }}
          role="button"
          tabIndex={i === Math.min(tabPoint, points.length - 1) ? 0 : -1}
        >
          <rect
            className="polygon-point-hit"
            height={pointHit}
            width={pointHit}
            x={p.x - pointHit / 2}
            y={p.y - pointHit / 2}
          />
          <circle
            className="proposed-point"
            cx={p.x}
            cy={p.y}
            r={
              (window.matchMedia("(pointer:coarse)").matches
                ? selected === i
                  ? 7
                  : 6
                : selected === i
                  ? 5
                  : 4) / scale
            }
            strokeWidth={2 / scale}
          />
        </g>
      ))}
      <AnimatePresence initial={false}>
        {hover && !held.current && (
          <g
            key="edge-preview"
            pointerEvents="none"
            transform={`translate(${hover.x},${hover.y})`}
          >
            <motion.g
              {...MOTION_PATTERNS.popover}
              className="polygon-add-preview"
              initial={reduced ? false : MOTION_PATTERNS.popover.initial}
              pointerEvents="none"
            >
              <rect
                height={13 / scale}
                rx={2 / scale}
                width={13 / scale}
                x={-6.5 / scale}
                y={-6.5 / scale}
              />
              <Plus
                aria-hidden
                className="polygon-white-icon"
                height={9 / scale}
                width={9 / scale}
                x={-4.5 / scale}
                y={-4.5 / scale}
              />
            </motion.g>
          </g>
        )}
      </AnimatePresence>
      {actionLayer &&
        createPortal(
          <AnimatePresence initial={false}>
            {selected !== null && action && points.length > 3 && (
              <PointActionPresence key="point-action">
                <g transform={`scale(${overlayScale})`}>
                  {/* biome-ignore lint/a11y/useSemanticElements: SVG point controls cannot contain native HTML buttons. */}
                  <g
                    aria-label={`Remove point ${selected + 1} of ${name}`}
                    data-area-id={id}
                    data-remove-point
                    onKeyDown={(event) => {
                      if (event.key === KEY_ENTER || event.key === KEY_SPACE) {
                        event.preventDefault();
                        const next = points.filter((_, i) => i !== selected);
                        if (validPolygon(next)) {
                          quietAt(selected);
                          onChange(next);
                          select(null);
                        }
                      }
                    }}
                    onPointerDown={(event) =>
                      start(event, selected, false, true)
                    }
                    role="button"
                    tabIndex={0}
                  >
                    <rect
                      className="polygon-point-hit"
                      height={
                        window.matchMedia("(pointer:coarse)").matches
                          ? 44 / scale
                          : 20 / scale
                      }
                      width={
                        window.matchMedia("(pointer:coarse)").matches
                          ? 44 / scale
                          : 20 / scale
                      }
                      x={
                        action.x -
                        (window.matchMedia("(pointer:coarse)").matches
                          ? 22
                          : 10) /
                          scale
                      }
                      y={
                        action.y -
                        (window.matchMedia("(pointer:coarse)").matches
                          ? 22
                          : 10) /
                          scale
                      }
                    />
                    <rect
                      className="polygon-remove-fill"
                      height={13 / scale}
                      rx={2 / scale}
                      width={13 / scale}
                      x={action.x - 6.5 / scale}
                      y={action.y - 6.5 / scale}
                    />
                    <Minus
                      aria-hidden
                      className="polygon-white-icon"
                      height={9 / scale}
                      width={9 / scale}
                      x={action.x - 4.5 / scale}
                      y={action.y - 4.5 / scale}
                    />
                  </g>
                </g>
              </PointActionPresence>
            )}
          </AnimatePresence>,
          actionLayer
        )}
      {feedbackIndex !== null && points[feedbackIndex] && (
        <g data-point-feedback pointerEvents="none">
          <rect
            className="polygon-remove-fill"
            height={13 / scale}
            rx={2 / scale}
            width={13 / scale}
            x={points[feedbackIndex].x - 6.5 / scale}
            y={points[feedbackIndex].y - 6.5 / scale}
          />
          <Minus
            aria-hidden
            className="polygon-white-icon"
            height={9 / scale}
            width={9 / scale}
            x={points[feedbackIndex].x - 4.5 / scale}
            y={points[feedbackIndex].y - 4.5 / scale}
          />
        </g>
      )}
    </g>
  );
}
