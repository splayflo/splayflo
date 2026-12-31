import type { ProceduralMotionScene } from "@/components/NodeUI/presets/ProceduralMotion/ProceduralMotion.types";
import type { MotionTrack } from "@/components/NodeUI/presets/ProceduralMotion/timelineTypes";
import { getMotionTrack } from "./getMotionTrack";

/** The low and high phrases of Struck Plate meet on the same final nodal bands. */
export function animateSandShapes(
  scene: ProceduralMotionScene
): ProceduralMotionScene {
  if (scene.generator !== "copper-sand") {
    return scene;
  }
  const a = getMotionTrack(scene, "pitchA");
  const b = getMotionTrack(scene, "pitchB");
  if (a.keys.length && b.keys.length) {
    return scene;
  }
  // Scale cue times from the eight-second study onto the current timeline.
  const phrase = (lane: MotionTrack, stops: [number, number][]): MotionTrack =>
    lane.keys.length
      ? lane
      : {
          ...lane,
          keys: stops.map(([seconds, value]) => ({
            time: (scene.duration * seconds) / 8,
            value,
            curve: "smooth",
          })),
        };
  return {
    ...scene,
    tracks: {
      ...scene.tracks,
      pitchA: phrase(a, [
        [0, a.value],
        [1.3, 165],
        [3.8, 220],
        [5.1, 330],
        [6.7, 440],
      ]),
      pitchB: phrase(b, [
        [0, b.value],
        [2.8, b.value],
        [3.55, 220],
        [4.25, 220],
        [5.5, 330],
        [6.7, 440],
      ]),
    },
  };
}
