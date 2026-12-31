import { isRecord } from "@splayflo/flow";
import type { PickedColor } from "@splayflo/uikit";
import { DEFAULT_CINEMATIC_STYLE_SETTINGS } from "../constants";
import type { CinematicStyleSettings } from "../types";

const HEX = /^#[0-9A-F]{6}$/i;

const isUnit = (value: unknown): value is number =>
  typeof value === "number" && value >= 0 && value <= 1;

function readColors(value: unknown): string[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  return value.flatMap((color) =>
    typeof color === "string" && HEX.test(color) ? [color.toUpperCase()] : []
  );
}

function readPoints(value: unknown): PickedColor[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((point) =>
    isRecord(point) &&
    isUnit(point.x) &&
    isUnit(point.y) &&
    typeof point.hex === "string" &&
    HEX.test(point.hex)
      ? [{ x: point.x, y: point.y, hex: point.hex.toUpperCase() }]
      : []
  );
}

/** The card's settings off node data. An unknown preset id is kept as is: the
 *  card says it is gone, and only the person's next choice replaces it. Keys
 *  from the stills design (`intensity`, `references`) are ignored. */
export function readCinematicStyleSettings(
  data: Record<string, unknown>
): CinematicStyleSettings {
  return {
    source: data.source === "image" ? "image" : "preset",
    presetId:
      typeof data.presetId === "string" && data.presetId !== ""
        ? data.presetId
        : DEFAULT_CINEMATIC_STYLE_SETTINGS.presetId,
    presetColors: readColors(data.presetColors),
    imagePoints: readPoints(data.imagePoints),
    imageAssetId:
      typeof data.imageAssetId === "string" ? data.imageAssetId : null,
    restyle:
      typeof data.restyle === "boolean"
        ? data.restyle
        : DEFAULT_CINEMATIC_STYLE_SETTINGS.restyle,
  };
}
