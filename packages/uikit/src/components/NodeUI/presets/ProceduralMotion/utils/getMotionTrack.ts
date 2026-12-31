import { PROCEDURAL_INK_PARAMETERS } from "@/components/NodeUI/presets/ProceduralMotion/constants";
import type { InkFlowPose } from "@/components/NodeUI/presets/ProceduralMotion/InkFlow.types";
import type { ProceduralMotionScene } from "@/components/NodeUI/presets/ProceduralMotion/ProceduralMotion.types";
import { STUDY_SCORES } from "@/components/NodeUI/presets/ProceduralMotion/studyScores";
import type {
  MotionCurve,
  MotionParameterId,
  MotionTrack,
  StudyParameter,
} from "@/components/NodeUI/presets/ProceduralMotion/timelineTypes";

function isInkParameter(id: MotionParameterId): id is keyof InkFlowPose {
  return PROCEDURAL_INK_PARAMETERS.some((parameter) => parameter.key === id);
}

function isStudyParameter(id: MotionParameterId): id is StudyParameter {
  return Object.hasOwn(STUDY_SCORES, id);
}

/** Authored keys take precedence over a study's opening score or legacy endpoints. */
export function getMotionTrack(
  scene: ProceduralMotionScene,
  id: MotionParameterId
): MotionTrack {
  const authored = scene.tracks?.[id];
  if (authored) {
    return authored;
  }
  if (isStudyParameter(id)) {
    const score = STUDY_SCORES[id];
    return {
      value: score.beats[0][1],
      keys:
        score.beats.length === 1
          ? []
          : score.beats.map(([position, value, curve]) => ({
              time: position * scene.duration,
              value,
              curve: curve ?? "smooth",
            })),
      ...("binding" in score && { binding: { ...score.binding } }),
    };
  }
  if (id === "redWidth") {
    return { value: 1, keys: [] };
  }
  let start: number;
  let end: number;
  let pacing: "linear" | "smooth";
  if (isInkParameter(id)) {
    start = scene.ink.start[id];
    end = scene.ink.end[id];
    pacing = scene.inkPacing;
  } else {
    start = scene.surface.start[id];
    end = scene.surface.end[id];
    pacing = scene.surfacePacing;
  }
  if (start === end) {
    return { value: start, keys: [] };
  }
  const curve: MotionCurve =
    scene.loop && pacing === "smooth" ? "legacy-cosine" : pacing;
  const keys = [
    { time: 0, value: start, curve },
    {
      time: scene.loop ? scene.duration / 2 : scene.duration,
      value: end,
      curve,
    },
  ];
  if (scene.loop) {
    keys.push({ time: scene.duration, value: start, curve });
  }
  return { value: start, keys };
}
