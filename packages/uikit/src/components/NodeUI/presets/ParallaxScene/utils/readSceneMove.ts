import {
  AIM_LIMIT,
  DEFAULT_SCENE_MOVE,
  DISTANCE_RANGE,
  HOME_KEY,
  LENS_ZOOM_RANGE,
  PAINTING_LENS_RANGE,
  PARALLAX_DURATION_RANGE,
  PARALLAX_EASINGS,
  PARALLAX_FPS_OPTIONS,
  PARALLAX_LOOPS,
  PARALLAX_RAMP_RANGE,
  PARALLAX_RESOLUTIONS,
  POSITION_LIMIT,
  SCENE_ASPECTS,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  CameraKey,
  SceneCamera,
  SceneMove,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readNumber(
  value: unknown,
  range: { min: number; max: number },
  fallback: number
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(range.max, Math.max(range.min, value));
}

function readChoice<T>(value: unknown, options: readonly T[], fallback: T): T {
  return options.find((option) => option === value) ?? fallback;
}

const POSITION_RANGE = { min: -POSITION_LIMIT, max: POSITION_LIMIT };
const AIM_RANGE = { min: -AIM_LIMIT, max: AIM_LIMIT };

/** A keyframe whose six fields are all numbers; anything else is null. */
function readKey(value: unknown): CameraKey | null {
  if (!isRecord(value)) {
    return null;
  }
  const { x, y, z, aimX, aimY, zoom } = value;
  if (
    typeof x !== "number" ||
    typeof y !== "number" ||
    typeof z !== "number" ||
    typeof aimX !== "number" ||
    typeof aimY !== "number" ||
    typeof zoom !== "number" ||
    !(
      Number.isFinite(x) &&
      Number.isFinite(y) &&
      Number.isFinite(z) &&
      Number.isFinite(aimX) &&
      Number.isFinite(aimY) &&
      Number.isFinite(zoom)
    )
  ) {
    return null;
  }
  return {
    x: readNumber(x, POSITION_RANGE, 0),
    y: readNumber(y, POSITION_RANGE, 0),
    z: readNumber(z, POSITION_RANGE, 0),
    aimX: readNumber(aimX, AIM_RANGE, 0),
    aimY: readNumber(aimY, AIM_RANGE, 0),
    zoom: readNumber(zoom, LENS_ZOOM_RANGE, 1),
  };
}

/** Each keyframe is read on its own: a broken one is home, the other stays. */
function readCamera(value: unknown): SceneCamera {
  const source = isRecord(value) ? value : {};
  return {
    start: readKey(source.start) ?? HOME_KEY,
    end: readKey(source.end) ?? HOME_KEY,
  };
}

/**
 * The scene's settings from anything: a missing or broken field takes its
 * default and numbers are held to their ranges. Only a version 3 move carries
 * a camera; an older one keeps its timing and starts both keyframes at home.
 */
export function readSceneMove(value: unknown): SceneMove {
  const source = isRecord(value) ? value : {};
  const fallback = DEFAULT_SCENE_MOVE;
  // Keep the farthest layer beyond the nearest, so the map has a span to cover.
  const nearest = readNumber(
    source.nearest,
    { min: DISTANCE_RANGE.min, max: DISTANCE_RANGE.max / 2 },
    fallback.nearest
  );
  const farthest = readNumber(
    source.farthest,
    DISTANCE_RANGE,
    fallback.farthest
  );
  return {
    version: 3,
    aspect: readChoice(source.aspect, SCENE_ASPECTS, fallback.aspect),
    resolution: readChoice(
      source.resolution,
      PARALLAX_RESOLUTIONS,
      fallback.resolution
    ),
    fps: readChoice(source.fps, PARALLAX_FPS_OPTIONS, fallback.fps),
    duration: readNumber(
      source.duration,
      PARALLAX_DURATION_RANGE,
      fallback.duration
    ),
    easing: readChoice(source.easing, PARALLAX_EASINGS, fallback.easing),
    ramp: readNumber(source.ramp, PARALLAX_RAMP_RANGE, fallback.ramp),
    loop: readChoice(source.loop, PARALLAX_LOOPS, fallback.loop),
    paintingLens: readNumber(
      source.paintingLens,
      PAINTING_LENS_RANGE,
      fallback.paintingLens
    ),
    nearest,
    farthest:
      farthest > nearest ? farthest : Math.min(DISTANCE_RANGE.max, nearest * 2),
    camera:
      source.version === 3
        ? readCamera(source.camera)
        : { start: HOME_KEY, end: HOME_KEY },
  };
}
