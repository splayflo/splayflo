import { isRecord } from "@/components/Compositor/utils/isRecord";
import { IMAGE_TRANSITION_SETTINGS } from "@/components/NodeUI/presets/ImageTransition/constants";
import type {
  ImageTransitionFraming,
  ImageTransitionScene,
  ImageTransitionSettings,
  ImageTransitionShot,
} from "@/components/NodeUI/presets/ImageTransition/ImageTransition.types";
import { normalizeImageTransitionDegrees } from "./normalizeImageTransitionDegrees";

export function readImageTransitionScene(
  value: unknown
): ImageTransitionScene | null {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    !Array.isArray(value.order) ||
    !value.order.every((id: unknown): id is string => typeof id === "string") ||
    new Set(value.order).size !== value.order.length ||
    !isRecord(value.shots) ||
    !isRecord(value.transitions) ||
    !isRecord(value.video)
  ) {
    return null;
  }
  if (value.loop !== undefined && typeof value.loop !== "boolean") {
    return null;
  }
  const number = (input: unknown, min: number, max: number) =>
    typeof input === "number" && Number.isFinite(input)
      ? Math.min(max, Math.max(min, input))
      : null;
  const framing = (input: unknown): ImageTransitionFraming | null => {
    if (!isRecord(input)) {
      return null;
    }
    const x = number(input.x, 0, 1),
      y = number(input.y, 0, 1),
      zoom = number(input.zoom, 1, 8),
      rotation =
        input.rotation === undefined
          ? undefined
          : number(input.rotation, -360, 360),
      stretchX =
        input.stretchX === undefined
          ? undefined
          : number(input.stretchX, 0.25, 4),
      stretchY =
        input.stretchY === undefined
          ? undefined
          : number(input.stretchY, 0.25, 4),
      bend = input.bend === undefined ? undefined : number(input.bend, -1, 1),
      noise = input.noise === undefined ? undefined : number(input.noise, 0, 1);
    if (
      x === null ||
      y === null ||
      zoom === null ||
      rotation === null ||
      stretchX === null ||
      stretchY === null ||
      bend === null ||
      noise === null
    ) {
      return null;
    }
    return {
      x,
      y,
      zoom,
      ...(rotation !== undefined && { rotation }),
      ...(stretchX !== undefined && { stretchX }),
      ...(stretchY !== undefined && { stretchY }),
      ...(bend !== undefined && { bend }),
      ...(noise !== undefined && { noise }),
    };
  };
  const shots: [string, ImageTransitionShot][] = [];
  for (const id of value.order) {
    const shot = value.shots[id];
    if (!isRecord(shot)) {
      return null;
    }
    const start = framing(shot.start),
      end = framing(shot.end),
      hold = number(shot.hold, 0.1, 30),
      motion = number(shot.motion, 0, 0.05),
      direction =
        typeof shot.direction === "number" && Number.isFinite(shot.direction)
          ? normalizeImageTransitionDegrees(shot.direction)
          : null;
    const easing = shot.easing ?? "smooth";
    if (
      !(start && end) ||
      hold === null ||
      motion === null ||
      direction === null ||
      (easing !== "linear" && easing !== "smooth" && easing !== "punch")
    ) {
      return null;
    }
    shots.push([id, { start, end, hold, motion, direction, easing }]);
  }
  const transitions: [string, ImageTransitionSettings][] = [];
  for (const [id, transition] of Object.entries(value.transitions)) {
    if (
      !(
        isRecord(transition) &&
        isRecord(transition.exit) &&
        isRecord(transition.entry)
      )
    ) {
      return null;
    }
    const duration = number(transition.duration, 0.1, 10),
      x = number(transition.exit.x, 0, 1),
      y = number(transition.exit.y, 0, 1),
      entryX = number(transition.entry.x, 0, 1),
      entryY = number(transition.entry.y, 0, 1),
      depth = number(transition.depth, 1, 256),
      focus = number(
        transition.focus === undefined
          ? IMAGE_TRANSITION_SETTINGS.focus
          : transition.focus,
        1,
        16
      ),
      arrivalScale = number(
        transition.arrivalScale === undefined
          ? IMAGE_TRANSITION_SETTINGS.arrivalScale
          : transition.arrivalScale,
        0.25,
        4
      ),
      arrivalAngle = number(
        transition.arrivalAngle === undefined
          ? IMAGE_TRANSITION_SETTINGS.arrivalAngle
          : transition.arrivalAngle,
        -180,
        180
      ),
      handoff = number(transition.handoff, 0.1, 0.9),
      softness = number(transition.softness, 0.01, 1),
      angle = number(
        transition.angle === undefined
          ? IMAGE_TRANSITION_SETTINGS.angle
          : transition.angle,
        -180,
        180
      ),
      distortion = number(
        transition.distortion === undefined
          ? IMAGE_TRANSITION_SETTINGS.distortion
          : transition.distortion,
        0,
        1
      ),
      spin = number(
        transition.spin === undefined
          ? IMAGE_TRANSITION_SETTINGS.spin
          : transition.spin,
        -180,
        180
      ),
      shear = number(
        transition.shear === undefined ? 0 : transition.shear,
        -1,
        1
      ),
      glitch = number(
        transition.glitch === undefined ? 0 : transition.glitch,
        0,
        1
      ),
      chromatic = number(
        transition.chromatic === undefined ? 0 : transition.chromatic,
        0,
        1
      ),
      stutter = number(
        transition.stutter === undefined ? 0 : transition.stutter,
        0,
        1
      ),
      impactWidth = number(
        transition.impactWidth === undefined
          ? IMAGE_TRANSITION_SETTINGS.impactWidth
          : transition.impactWidth,
        0.02,
        0.5
      );
    const connection =
      transition.connection === undefined ? false : transition.connection;
    const style = transition.style === undefined ? "dive" : transition.style;
    const easing =
      transition.easing === undefined ? "smooth" : transition.easing;
    if (
      duration === null ||
      x === null ||
      y === null ||
      entryX === null ||
      entryY === null ||
      depth === null ||
      focus === null ||
      arrivalScale === null ||
      arrivalAngle === null ||
      handoff === null ||
      softness === null ||
      angle === null ||
      distortion === null ||
      spin === null ||
      shear === null ||
      glitch === null ||
      chromatic === null ||
      stutter === null ||
      impactWidth === null ||
      typeof connection !== "boolean" ||
      (style !== "dive" &&
        style !== "push" &&
        style !== "wipe" &&
        style !== "flow" &&
        style !== "dissolve") ||
      (easing !== "smooth" && easing !== "linear" && easing !== "punch")
    ) {
      return null;
    }
    transitions.push([
      id,
      {
        duration,
        exit: { x, y },
        entry: { x: entryX, y: entryY },
        depth,
        focus,
        arrivalScale,
        arrivalAngle,
        handoff,
        softness,
        style,
        angle,
        distortion,
        spin,
        easing,
        connection,
        shear,
        glitch,
        chromatic,
        stutter,
        impactWidth,
      },
    ]);
  }
  const { fps, resolution } = value.video;
  if (
    (fps !== 30 && fps !== 60) ||
    (resolution !== "720p" && resolution !== "1080p")
  ) {
    return null;
  }
  return {
    version: 1,
    ...(typeof value.loop === "boolean" && { loop: value.loop }),
    order: value.order,
    shots: Object.fromEntries(shots),
    transitions: Object.fromEntries(transitions),
    video: { fps, resolution },
  };
}
