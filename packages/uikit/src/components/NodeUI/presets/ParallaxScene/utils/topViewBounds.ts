import type { SceneFrame } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { viewConeAt } from "./viewConeAt";

/** Room past the widest thing across, so nothing sits on the box's edge. */
const ACROSS_MARGIN = 1.05;
/** The top sits this far past the farthest line or dot. */
const TOP_SHARE = 1.25;

/**
 * What the top view shows, in meters along the home direction: from the
 * nearest of 1 m behind home, either camera and every moving thing's place,
 * to a quarter past the farthest of the move's Farthest, every layer and
 * every moving thing's place. `across` is the half width, in `asinh` meters
 * (the map's scale, log-like far out and linear near zero), that holds both
 * cones at the top, both cameras and every moving thing.
 */
export function topViewBounds(
  frame: SceneFrame,
  { farthest }: { farthest: number }
): {
  bottom: number;
  top: number;
  across: number;
} {
  const { start, end } = frame.camera;
  const thingZs = frame.objects.flatMap((thing) => [
    thing.start.z,
    thing.end.z,
  ]);
  const top =
    TOP_SHARE *
    Math.max(
      farthest,
      ...frame.layers.map((layer) => layer.distance),
      ...thingZs
    );
  const bottom = Math.min(-1, start.z, end.z, ...thingZs);
  const xs = [start.x, end.x];
  for (const key of [start, end]) {
    const cone = viewConeAt(frame.view, key, top);
    if (cone) {
      xs.push(cone.left, cone.right);
    }
  }
  for (const thing of frame.objects) {
    xs.push(thing.start.x, thing.end.x);
  }
  const widest = Math.max(1, ...xs.map((x) => Math.abs(x)));
  return { bottom, top, across: Math.asinh(widest) * ACROSS_MARGIN };
}
