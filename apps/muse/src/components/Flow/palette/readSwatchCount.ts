import {
  DEFAULT_SWATCH_COUNT,
  MAX_SWATCH_COUNT,
  MIN_SWATCH_COUNT,
} from "./constants";

export function readSwatchCount(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return DEFAULT_SWATCH_COUNT;
  }
  return Math.min(MAX_SWATCH_COUNT, Math.max(MIN_SWATCH_COUNT, value));
}
