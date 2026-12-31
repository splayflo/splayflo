import {
  DEFAULT_MODEL_VIEW,
  MODEL_VIEW_ELEVATION_RANGE,
  MODEL_VIEW_LENS_RANGE_MM,
} from "./constants";
import type { ModelView } from "./types";

const finite = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

const clamp = (value: number, [low, high]: readonly [number, number]): number =>
  Math.min(high, Math.max(low, value));

/**
 * Reads a view out of anything: each missing or malformed field takes the
 * default view's value, the elevation and the lens are held to their ranges,
 * and the azimuth stays as it is, however many turns.
 */
export function clampModelView(view: unknown): ModelView {
  const record =
    typeof view === "object" && view !== null && !Array.isArray(view)
      ? view
      : {};
  const field = (key: keyof ModelView): number | undefined =>
    finite(Reflect.get(record, key));
  return {
    azimuth: field("azimuth") ?? DEFAULT_MODEL_VIEW.azimuth,
    elevation: clamp(
      field("elevation") ?? DEFAULT_MODEL_VIEW.elevation,
      MODEL_VIEW_ELEVATION_RANGE
    ),
    lens: clamp(
      field("lens") ?? DEFAULT_MODEL_VIEW.lens,
      MODEL_VIEW_LENS_RANGE_MM
    ),
  };
}
