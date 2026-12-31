import { useRef, useState } from "react";
import {
  DISTANCE_RANGE,
  NEAR_M,
  SCENE_MOMENTS,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  CameraKey,
  SceneFrame,
  SceneMoment,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { clamp } from "@/components/NodeUI/presets/ParallaxScene/utils/clamp";
import { formatMeters } from "@/components/NodeUI/presets/ParallaxScene/utils/formatMeters";
import { topViewBounds } from "@/components/NodeUI/presets/ParallaxScene/utils/topViewBounds";
import { topViewMap } from "@/components/NodeUI/presets/ParallaxScene/utils/topViewMap";
import { viewConeAt } from "@/components/NodeUI/presets/ParallaxScene/utils/viewConeAt";
import { cn } from "@/utils/cn";

/** The map's box, in SVG units; it scales to the panel's width. */
const WIDTH = 288;
const HEIGHT = 208;
const PAD = 10;
/** Points along each edge of a cone. */
const CONE_SAMPLES = 32;
const BOX = { width: WIDTH, height: HEIGHT, pad: PAD };
const EDGES = ["nearest", "farthest"] satisfies readonly (
  | "nearest"
  | "farthest"
)[];
const EDGE_LABELS = { nearest: "Nearest", farthest: "Farthest" } satisfies {
  nearest: string;
  farthest: string;
};

type Bounds = ReturnType<typeof topViewBounds>;
type Target =
  | { kind: "nearest" }
  | { kind: "farthest" }
  | { kind: "layer"; key: string }
  | { kind: "camera" }
  | { kind: "thing"; key: string };
type Drag = {
  pointerId: number;
  target: Target;
  bounds: Bounds;
  from: { x: number; y: number };
  at: { x: number; y: number };
  /** SVG units per screen pixel. */
  ratio: { x: number; y: number };
  moved: boolean;
};

type SceneTopViewProps = {
  frame: SceneFrame;
  /** The move's Nearest and Farthest, in meters from home: their own lines, apart from any layer's. */
  nearest: number;
  farthest: number;
  /** The keyframe being edited; null draws both cones dashed and drags only the lines. */
  moment: SceneMoment | null;
  selected: string | null;
  onNearest: (z: number) => void;
  onFarthest: (z: number) => void;
  onLayerDistance: (key: string, z: number) => void;
  onCamera: (place: { x: number; z: number }) => void;
  onObject: (key: string, place: { x: number; z: number }) => void;
  /** A drag ended: its edits were one undo step. */
  onGestureEnd: () => void;
};

/**
 * The world from above (spec, "The top view"): the camera at the bottom
 * with its view cone at Start and at End, each scene layer a line across the
 * cone at its distance, each moving thing a dot at Start and at End joined by
 * its path, and Nearest and Farthest as lines of their own, thicker. Both
 * axes are `asinh` meters, so kilometers fit and a camera behind home still
 * draws. Its own drags set Nearest and Farthest (from their lines only), a
 * layer's distance (from its line, the first and last included), the shown
 * camera's place and a thing's place at the shown moment; it takes no
 * gesture from the picture.
 */
export function SceneTopView({
  frame,
  nearest,
  farthest,
  moment,
  selected,
  onNearest,
  onFarthest,
  onLayerDistance,
  onCamera,
  onObject,
  onGestureEnd,
}: SceneTopViewProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const drag = useRef<Drag | null>(null);
  // While a drag runs the map keeps its scale, so the line under the pointer
  // stays there. State, not the ref: the drag's end draws the map anew.
  const [frozen, setFrozen] = useState<Bounds | null>(null);
  const bounds = frozen ?? topViewBounds(frame, { farthest });
  const shown = moment ? frame.camera[moment] : null;
  const map = topViewMap(bounds, BOX);
  const { toX, toY } = map;

  const coneOf = (key: CameraKey) => {
    const near = key.z + NEAR_M;
    if (!(bounds.top > near)) {
      return "";
    }
    const right: string[] = [];
    const left: string[] = [];
    for (let i = 0; i <= CONE_SAMPLES; i++) {
      // Spaced by ratio, so the near end (where asinh is linear) has points too.
      const z =
        key.z + NEAR_M * ((bounds.top - key.z) / NEAR_M) ** (i / CONE_SAMPLES);
      const cone = viewConeAt(frame.view, key, z);
      if (cone) {
        const y = toY(z).toFixed(2);
        right.push(`${toX(cone.right).toFixed(2)},${y}`);
        left.push(`${toX(cone.left).toFixed(2)},${y}`);
      }
    }
    const apex = `${toX(key.x).toFixed(2)},${toY(key.z).toFixed(2)}`;
    return [...right.reverse(), apex, ...left].join(" ");
  };

  /** A layer line's ends: across the shown cone (else either cone) at its distance. */
  const spanAt = (z: number) => {
    const keys = shown ? [shown] : [frame.camera.start, frame.camera.end];
    let left = Number.POSITIVE_INFINITY;
    let right = Number.NEGATIVE_INFINITY;
    for (const key of keys) {
      const cone = viewConeAt(frame.view, key, z);
      if (cone) {
        left = Math.min(left, toX(cone.left));
        right = Math.max(right, toX(cone.right));
      }
    }
    if (!(right > left)) {
      // The camera has passed it: a short line in the middle, still draggable.
      return { left: WIDTH * 0.4, right: WIDTH * 0.6 };
    }
    return {
      left: Math.max(PAD, left),
      right: Math.min(WIDTH - PAD, right),
    };
  };

  const begin = (
    event: React.PointerEvent<SVGGElement>,
    target: Target,
    at: { x: number; y: number }
  ) => {
    if (!event.isPrimary || event.button !== 0 || drag.current) {
      return;
    }
    event.stopPropagation();
    const box = svgRef.current?.getBoundingClientRect();
    const ratio =
      box && box.width > 0 && box.height > 0
        ? { x: WIDTH / box.width, y: HEIGHT / box.height }
        : { x: 1, y: 1 };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = {
      pointerId: event.pointerId,
      target,
      bounds,
      from: { x: event.clientX, y: event.clientY },
      at,
      ratio,
      moved: false,
    };
    setFrozen(bounds);
  };

  const onMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const active = drag.current;
    if (!active || event.pointerId !== active.pointerId) {
      return;
    }
    active.moved = true;
    const x = active.at.x + (event.clientX - active.from.x) * active.ratio.x;
    const y = active.at.y + (event.clientY - active.from.y) * active.ratio.y;
    const frozen = topViewMap(active.bounds, BOX);
    const place = { x: frozen.fromX(x), z: frozen.fromY(y) };
    const distance = clamp(place.z, DISTANCE_RANGE);
    const { target } = active;
    if (target.kind === "nearest") {
      onNearest(distance);
    } else if (target.kind === "farthest") {
      onFarthest(distance);
    } else if (target.kind === "layer") {
      onLayerDistance(target.key, distance);
    } else if (target.kind === "camera") {
      onCamera(place);
    } else {
      onObject(target.key, place);
    }
  };

  const onEnd = (event: React.PointerEvent<SVGSVGElement>) => {
    const active = drag.current;
    if (!active || event.pointerId !== active.pointerId) {
      return;
    }
    drag.current = null;
    setFrozen(null);
    if (active.moved) {
      onGestureEnd();
    }
  };

  return (
    <svg
      className="h-auto w-full touch-none select-none rounded-md bg-glass-inset-bg"
      data-slot="parallax-top-view"
      onLostPointerCapture={onEnd}
      onPointerCancel={onEnd}
      onPointerMove={onMove}
      onPointerUp={onEnd}
      ref={svgRef}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
    >
      <title>The scene from above</title>
      {SCENE_MOMENTS.map((at) => (
        <polyline
          className={cn(
            "fill-none",
            at === moment ? "stroke-primary" : "stroke-muted-foreground"
          )}
          data-moment={at}
          data-slot="parallax-top-cone"
          key={at}
          points={coneOf(frame.camera[at])}
          strokeDasharray={at === moment ? undefined : "4 3"}
          strokeWidth={at === moment ? 1.5 : 1}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {frame.layers.map((layer) => {
        const y = toY(layer.distance);
        const { left, right } = spanAt(layer.distance);
        return (
          <g
            className="cursor-ns-resize"
            data-key={layer.key}
            data-slot="parallax-top-layer"
            key={layer.key}
            onPointerDown={(event) =>
              begin(event, { kind: "layer", key: layer.key }, { x: 0, y })
            }
          >
            <line
              className="stroke-transparent"
              strokeWidth={12}
              x1={left}
              x2={right}
              y1={y}
              y2={y}
            />
            <line
              className="stroke-foreground/70"
              data-visible
              strokeLinecap="round"
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
              x1={left}
              x2={right}
              y1={y}
              y2={y}
            />
          </g>
        );
      })}
      {/* After the layers, so where a layer sits at Nearest or Farthest
          (as the depth map's first and last do) a press takes the edge. */}
      {EDGES.map((which) => {
        const distance = which === "nearest" ? nearest : farthest;
        const y = toY(distance);
        const { left, right } = spanAt(distance);
        return (
          <g
            className="cursor-ns-resize"
            data-edge={which}
            data-slot="parallax-top-edge"
            key={which}
            onPointerDown={(event) =>
              begin(event, { kind: which }, { x: 0, y })
            }
          >
            <line
              className="stroke-transparent"
              strokeWidth={12}
              x1={left}
              x2={right}
              y1={y}
              y2={y}
            />
            <line
              className="stroke-foreground/70"
              data-visible
              strokeLinecap="round"
              strokeWidth={3}
              vectorEffect="non-scaling-stroke"
              x1={left}
              x2={right}
              y1={y}
              y2={y}
            />
            <text
              className="fill-muted-foreground text-[9px]"
              x={PAD}
              y={y - 4}
            >
              {`${EDGE_LABELS[which]} ${formatMeters(distance)}`}
            </text>
          </g>
        );
      })}
      {frame.objects.map((thing) => {
        const lit = thing.key === selected;
        return (
          <g data-slot="parallax-top-path" key={thing.key}>
            <line
              className={cn(lit ? "stroke-primary" : "stroke-foreground/50")}
              strokeDasharray="3 2"
              vectorEffect="non-scaling-stroke"
              x1={toX(thing.start.x)}
              x2={toX(thing.end.x)}
              y1={toY(thing.start.z)}
              y2={toY(thing.end.z)}
            />
            {SCENE_MOMENTS.map((at) => {
              const place = thing[at];
              const x = toX(place.x);
              const y = toY(place.z);
              const live = at === moment;
              return (
                <g
                  className={cn(live && "cursor-move")}
                  data-key={thing.key}
                  data-moment={at}
                  data-slot="parallax-top-thing"
                  key={at}
                  onPointerDown={(event) => {
                    if (live) {
                      begin(event, { kind: "thing", key: thing.key }, { x, y });
                    }
                  }}
                >
                  <circle className="fill-transparent" cx={x} cy={y} r={9} />
                  <circle
                    className={cn(
                      lit ? "fill-primary" : "fill-foreground",
                      !live && "opacity-40"
                    )}
                    cx={x}
                    cy={y}
                    r={live ? 4 : 3}
                  />
                </g>
              );
            })}
          </g>
        );
      })}
      {SCENE_MOMENTS.map((at) => {
        const key = frame.camera[at];
        const x = toX(key.x);
        const y = toY(key.z);
        const live = at === moment && !frame.cameraLocked;
        return (
          <g
            className={cn(live && "cursor-move")}
            data-moment={at}
            data-slot="parallax-top-camera"
            key={at}
            onPointerDown={(event) => {
              if (live) {
                begin(event, { kind: "camera" }, { x, y });
              }
            }}
          >
            <circle className="fill-transparent" cx={x} cy={y} r={10} />
            <circle
              className={cn(
                at === moment ? "fill-primary" : "fill-muted-foreground"
              )}
              cx={x}
              cy={y}
              r={at === moment ? 5 : 3.5}
            />
          </g>
        );
      })}
    </svg>
  );
}
