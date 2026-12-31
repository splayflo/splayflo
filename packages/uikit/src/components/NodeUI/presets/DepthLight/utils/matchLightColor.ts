import { DEPTH_LIGHT_COLORS } from "@/components/NodeUI/presets/DepthLight/constants";

type LightColorName = keyof typeof DEPTH_LIGHT_COLORS;

/** The presets, in the order their tiles are shown. */
export const LIGHT_COLOR_NAMES = [
  "candle",
  "tungsten",
  "warm",
  "softWhite",
  "white",
  "moonlight",
] satisfies LightColorName[];

/** How far a channel may sit from a preset's and still be that preset: one 8-bit step. */
const TOLERANCE = 1 / 255;

/** The preset a light color is, or `custom`. A preset saved through a hex picker still counts. */
export function matchLightColor(
  color: readonly number[]
): LightColorName | "custom" {
  return (
    LIGHT_COLOR_NAMES.find((name) =>
      DEPTH_LIGHT_COLORS[name].every(
        (channel, index) =>
          Math.abs(channel - (color[index] ?? Number.NaN)) <= TOLERANCE
      )
    ) ?? "custom"
  );
}
