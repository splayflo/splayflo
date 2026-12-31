import type {
  FrameObject,
  ThingRecord,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/** A moving thing's size and places, as the editor writes them back. */
export function recordOf(thing: FrameObject): ThingRecord {
  return { size: thing.size, start: thing.start, end: thing.end };
}
