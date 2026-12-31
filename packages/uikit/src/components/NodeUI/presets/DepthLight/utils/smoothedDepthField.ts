import type { DepthLightField } from "@/components/NodeUI/presets/DepthLight/DepthLight.types";
import { smoothDepthBands } from "./smoothDepthBands";

/**
 * The depth smoothed over `percent` of the map's width. Marigold's PNG holds
 * 256 depth levels; under grazing light each step shows as a band, and the
 * smoothing melts the steps and keeps the edges.
 */
export function smoothedDepthField(
  raw: DepthLightField,
  percent: number
): DepthLightField {
  return {
    ...raw,
    values: smoothDepthBands(
      raw.values,
      raw.width,
      raw.height,
      (percent / 100) * raw.width
    ),
  };
}
