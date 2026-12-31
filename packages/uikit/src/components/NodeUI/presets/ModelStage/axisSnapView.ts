import { MODEL_VIEW_ELEVATION_RANGE } from "./constants";
import type { ModelAxis } from "./projectModelAxes";
import type { ModelView } from "./types";

const SIDE_AZIMUTH: Record<"x" | "z", Record<1 | -1, number>> = {
  x: { 1: 90, [-1]: 270 },
  z: { 1: 0, [-1]: 180 },
};

/**
 * The view a press on an axis end of the gizmo goes to: out along that axis,
 * looking back at the model. The X and Z ends are level side views (+Z is the
 * front, azimuth 0); the Y ends look from as high or as low as the elevation
 * range allows, keeping the azimuth. The lens is always kept.
 */
export function axisSnapView(
  axis: ModelAxis,
  sign: 1 | -1,
  current: ModelView
): ModelView {
  if (axis === "y") {
    const [low, high] = MODEL_VIEW_ELEVATION_RANGE;
    return { ...current, elevation: sign === 1 ? high : low };
  }
  return { ...current, azimuth: SIDE_AZIMUTH[axis][sign], elevation: 0 };
}
