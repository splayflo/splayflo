import {
  COMPOSITION_LIMITS,
  TEXT_SIZES,
} from "@/components/Compositor/constants";
import type { CompositionMark } from "@/components/Compositor/types";
import { isFiniteNumber } from "./isFiniteNumber";
import { isRecord } from "./isRecord";
import { readMarkBase } from "./readMarkBase";
import { readPoint } from "./readPoint";
import { readStrokePoints } from "./readStrokePoints";

export function readCompositionMark(
  value: unknown
): CompositionMark | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const base = readMarkBase(value);
  if (!base) {
    return undefined;
  }
  const { kind } = value;
  if (kind === "arrow") {
    const from = readPoint(value.from);
    const to = readPoint(value.to);
    return from && to ? { ...base, kind, from, to } : undefined;
  }
  if (kind === "rect" || kind === "ellipse") {
    const { x, y, width, height, rotation } = value;
    if (
      !(
        isFiniteNumber(x) &&
        isFiniteNumber(y) &&
        isFiniteNumber(width) &&
        width > 0 &&
        isFiniteNumber(height) &&
        height > 0 &&
        isFiniteNumber(rotation)
      )
    ) {
      return undefined;
    }
    return { ...base, kind, x, y, width, height, rotation };
  }
  if (kind === "text") {
    const { x, y, text, rotation } = value;
    const size = TEXT_SIZES.find((name) => name === value.size);
    if (
      !(
        isFiniteNumber(x) &&
        isFiniteNumber(y) &&
        isFiniteNumber(rotation) &&
        typeof text === "string" &&
        text.trim() !== "" &&
        text.length <= COMPOSITION_LIMITS.textLength &&
        size
      )
    ) {
      return undefined;
    }
    return { ...base, kind, x, y, text, size, rotation };
  }
  if (kind === "stroke") {
    const points = readStrokePoints(value.points);
    return points ? { ...base, kind, points } : undefined;
  }
  return undefined;
}
