import type { ModelView } from "./types";

export type ModelAxis = "x" | "y" | "z";

/** One end of an axis as the camera sees it. */
export type ModelAxisEnd = {
  axis: ModelAxis;
  sign: 1 | -1;
  /** Screen direction from the gizmo's center, unit length at most: x right, y down. */
  x: number;
  y: number;
  /** Toward the camera, from −1 (pointing away) to 1 (pointing at it). */
  depth: number;
};

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/**
 * The six axis ends of the model's space, projected the way `viewCamera`
 * looks at the model from `view` (no roll, world up kept up), sorted far to
 * near so an overlay that draws them in order puts the nearer ones on top.
 */
export function projectModelAxes(view: ModelView): ModelAxisEnd[] {
  const sinA = Math.sin(toRadians(view.azimuth));
  const cosA = Math.cos(toRadians(view.azimuth));
  const sinE = Math.sin(toRadians(view.elevation));
  const cosE = Math.cos(toRadians(view.elevation));
  const positive: Omit<ModelAxisEnd, "sign">[] = [
    { axis: "x", x: cosA, y: sinA * sinE, depth: sinA * cosE },
    { axis: "y", x: 0, y: -cosE, depth: sinE },
    { axis: "z", x: -sinA, y: cosA * sinE, depth: cosA * cosE },
  ];
  return positive
    .flatMap((end): ModelAxisEnd[] => [
      { ...end, sign: 1 },
      { axis: end.axis, sign: -1, x: -end.x, y: -end.y, depth: -end.depth },
    ])
    .sort((a, b) => a.depth - b.depth);
}
