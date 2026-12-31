import { isRecord } from "@/components/Compositor/utils/isRecord";
import { DEPTH_LIGHT_RANGES } from "@/components/NodeUI/presets/DepthLight/constants";
import type {
  DepthLighting,
  DepthLightKey,
  DepthLightPoint,
  DepthLightScene,
  DepthLightVideo,
} from "@/components/NodeUI/presets/DepthLight/DepthLight.types";
import {
  PARALLAX_DURATION_RANGE,
  PARALLAX_EASINGS,
  PARALLAX_FPS_OPTIONS,
  PARALLAX_LOOPS,
  PARALLAX_RAMP_RANGE,
  PARALLAX_RESOLUTIONS,
} from "@/components/NodeUI/presets/ParallaxScene/constants";

const UNIT = { min: 0, max: 1 };

function readNumber(
  value: unknown,
  range: { min: number; max: number }
): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }
  return Math.min(range.max, Math.max(range.min, value));
}

function readChoice<T>(value: unknown, options: readonly T[]): T | null {
  return options.find((option) => option === value) ?? null;
}

function readPoint(value: unknown): DepthLightPoint | null {
  if (!isRecord(value)) {
    return null;
  }
  const x = readNumber(value.x, UNIT);
  const y = readNumber(value.y, UNIT);
  return x === null || y === null ? null : { x, y };
}

function readColor(value: unknown): DepthLightKey["color"] | null {
  if (!Array.isArray(value) || value.length !== 3) {
    return null;
  }
  const red = readNumber(value[0], UNIT);
  const green = readNumber(value[1], UNIT);
  const blue = readNumber(value[2], UNIT);
  return red === null || green === null || blue === null
    ? null
    : [red, green, blue];
}

function readKey(value: unknown): DepthLightKey | null {
  if (!isRecord(value)) {
    return null;
  }
  const light = readPoint(value.light);
  const aim = readPoint(value.aim);
  const color = readColor(value.color);
  const lightDepth = readNumber(
    value.lightDepth,
    DEPTH_LIGHT_RANGES.lightDepth
  );
  const intensity = readNumber(value.intensity, DEPTH_LIGHT_RANGES.intensity);
  const cone = readNumber(value.cone, DEPTH_LIGHT_RANGES.cone);
  const fog = readNumber(value.fog, DEPTH_LIGHT_RANGES.fog);
  const ambient = readNumber(value.ambient, DEPTH_LIGHT_RANGES.ambient);
  if (
    !(light && aim && color) ||
    lightDepth === null ||
    intensity === null ||
    cone === null ||
    fog === null ||
    ambient === null
  ) {
    return null;
  }
  return { light, aim, lightDepth, intensity, cone, fog, ambient, color };
}

function readScene(value: unknown): DepthLightScene | null {
  if (!isRecord(value)) {
    return null;
  }
  const range = readNumber(value.range, DEPTH_LIGHT_RANGES.range);
  const thickness = readNumber(value.thickness, DEPTH_LIGHT_RANGES.thickness);
  const smoothing = readNumber(value.smoothing, DEPTH_LIGHT_RANGES.smoothing);
  return range === null || thickness === null || smoothing === null
    ? null
    : { range, thickness, smoothing };
}

function readVideo(value: unknown): DepthLightVideo | null {
  if (!isRecord(value)) {
    return null;
  }
  const duration = readNumber(value.duration, PARALLAX_DURATION_RANGE);
  const ramp = readNumber(value.ramp, PARALLAX_RAMP_RANGE);
  const easing = readChoice(value.easing, PARALLAX_EASINGS);
  const loop = readChoice(value.loop, PARALLAX_LOOPS);
  const fps = readChoice(value.fps, PARALLAX_FPS_OPTIONS);
  const resolution = readChoice(value.resolution, PARALLAX_RESOLUTIONS);
  if (
    duration === null ||
    ramp === null ||
    easing === null ||
    loop === null ||
    fps === null ||
    resolution === null
  ) {
    return null;
  }
  return { duration, easing, ramp, loop, fps, resolution };
}

/**
 * The lighting a node stores. Nothing stored is the worked-out state; a shape
 * this build would not write is unreadable (the card says so and shows the
 * worked-out state); numbers outside their ranges are clamped to them.
 */
export function readDepthLighting(value: unknown): {
  lighting: DepthLighting | null;
  unreadable: boolean;
} {
  if (value === null || value === undefined) {
    return { lighting: null, unreadable: false };
  }
  if (!isRecord(value) || value.version !== 1) {
    return { lighting: null, unreadable: true };
  }
  const start = readKey(value.start);
  const end = readKey(value.end);
  const scene = readScene(value.scene);
  const video = readVideo(value.video);
  if (!(start && end && scene && video)) {
    return { lighting: null, unreadable: true };
  }
  return {
    lighting: { version: 1, start, end, scene, video },
    unreadable: false,
  };
}
