import {
  DEFAULT_OBJECT_SETTINGS,
  OBJECT_SIZE_RANGE,
  POSITION_LIMIT,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  SceneObjectSettings,
  WorldPlace,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const clamp = (value: number, range: { min: number; max: number }) =>
  Math.min(range.max, Math.max(range.min, value));

const POSITION_RANGE = { min: -POSITION_LIMIT, max: POSITION_LIMIT };

/**
 * A place needs a finite x, y and z; an old placement has no z, so it is null.
 * Each is held to the position limit only: a camera behind home sees things
 * nearer than the nearest layer, or behind home, and gestures put them there.
 */
function readPlace(value: unknown): WorldPlace | null {
  if (!isRecord(value)) {
    return null;
  }
  const { x, y, z } = value;
  if (
    typeof x !== "number" ||
    typeof y !== "number" ||
    typeof z !== "number" ||
    !(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z))
  ) {
    return null;
  }
  return {
    x: clamp(x, POSITION_RANGE),
    y: clamp(y, POSITION_RANGE),
    z: clamp(z, POSITION_RANGE),
  };
}

/** One moving thing's wire from anything; a missing or broken field takes its default. */
export function readObjectSettings(value: unknown): SceneObjectSettings {
  const source = isRecord(value) ? value : {};
  const { size } = source;
  const start = readPlace(source.start);
  const end = readPlace(source.end);
  const sized = typeof size === "number" && Number.isFinite(size);
  if (!(sized || start || end)) {
    return DEFAULT_OBJECT_SETTINGS;
  }
  return {
    version: 1,
    size: sized ? clamp(size, OBJECT_SIZE_RANGE) : null,
    start,
    end,
  };
}
