import { cn } from "@/utils/cn";
import { axisSnapView } from "./axisSnapView";
import { type ModelAxis, projectModelAxes } from "./projectModelAxes";
import type { ModelView } from "./types";

/** The gizmo's square, its center, and how far an axis reaches from it. */
const SIZE = 72;
const CENTER = SIZE / 2;
const REACH = 24;
/** A positive end is a labeled disc, a negative one a smaller ring. */
const END_PX = { 1: 16, [-1]: 12 } as const;

const NAMES: Record<ModelAxis, Record<1 | -1, string>> = {
  x: { 1: "Side view from +X", [-1]: "Side view from −X" },
  y: { 1: "Top view", [-1]: "Bottom view" },
  z: { 1: "Front view", [-1]: "Back view" },
};

const LINE_CLASS: Record<ModelAxis, string> = {
  x: "stroke-axis-x",
  y: "stroke-axis-y",
  z: "stroke-axis-z",
};

const DISC_CLASS: Record<ModelAxis, string> = {
  x: "bg-axis-x",
  y: "bg-axis-y",
  z: "bg-axis-z",
};

const RING_CLASS: Record<ModelAxis, string> = {
  x: "border-axis-x",
  y: "border-axis-y",
  z: "border-axis-z",
};

export type ModelAxisGizmoProps = {
  /** The angle on screen; the gizmo turns with it. */
  view: ModelView;
  /** A press on an axis end: the view out along that axis. */
  onSnap: (view: ModelView) => void;
};

/**
 * The live view's orientation gizmo: the model's X, Y and Z axes as the camera
 * sees them, in the colors every 3D tool gives them, a labeled disc on each
 * positive end and a ring on each negative one. Each end is a button that
 * takes the camera out along its axis (`axisSnapView`). Nearer ends draw on
 * top of farther ones.
 */
export function ModelAxisGizmo({ view, onSnap }: ModelAxisGizmoProps) {
  const ends = projectModelAxes(view);
  return (
    // biome-ignore lint/a11y/useSemanticElements: an SVG cannot be a fieldset; the group names the axis buttons
    <svg
      aria-label="Axes"
      className="nodrag nopan nokey size-[72px] overflow-visible rounded-full bg-glass-bg/80"
      data-slot="model-axis-gizmo"
      role="group"
      viewBox={`0 0 ${SIZE} ${SIZE}`}
    >
      {ends
        .filter((end) => end.sign === 1)
        .map((end) => (
          <line
            className={LINE_CLASS[end.axis]}
            key={end.axis}
            strokeLinecap="round"
            strokeWidth={2}
            x1={CENTER}
            x2={CENTER + end.x * REACH}
            y1={CENTER}
            y2={CENTER + end.y * REACH}
          />
        ))}
      {ends.map((end) => {
        const px = END_PX[end.sign];
        const name = NAMES[end.axis][end.sign];
        return (
          <foreignObject
            height={px}
            key={`${end.axis}${end.sign}`}
            width={px}
            x={CENTER + end.x * REACH - px / 2}
            y={CENTER + end.y * REACH - px / 2}
          >
            <button
              aria-label={name}
              className={cn(
                "flex size-full items-center justify-center rounded-full font-medium text-[0.625rem] text-white leading-none",
                end.sign === 1
                  ? DISC_CLASS[end.axis]
                  : cn("border-2 bg-glass-bg", RING_CLASS[end.axis])
              )}
              onClick={() => onSnap(axisSnapView(end.axis, end.sign, view))}
              title={name}
              type="button"
            >
              {end.sign === 1 ? end.axis.toUpperCase() : null}
            </button>
          </foreignObject>
        );
      })}
    </svg>
  );
}
