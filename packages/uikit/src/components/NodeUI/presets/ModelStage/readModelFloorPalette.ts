import { cssColorToHex } from "@/components/NodeUI/CameraPathEditor/CameraStage/cssColorToHex";
import type { ModelFloorPalette } from "./createModelFloor";

/** The theme token behind each floor color, and its color without a theme. */
const FLOOR_TOKENS: Readonly<
  Record<keyof ModelFloorPalette, { token: string; fallback: string }>
> = {
  grid: { token: "--color-border", fallback: "#cdced6" },
  x: { token: "--color-axis-x", fallback: "#e5484d" },
  z: { token: "--color-axis-z", fallback: "#0090ff" },
};

/**
 * The floor's colors, read from the theme tokens in scope at `element`, so the
 * floor follows the light and dark themes like the rest of the view.
 */
export function readModelFloorPalette(
  element: Element,
  readToken: (token: string) => string = (token) =>
    getComputedStyle(element).getPropertyValue(token).trim(),
  toHex: (value: string, fallback: string) => string = cssColorToHex
): ModelFloorPalette {
  const color = (key: keyof ModelFloorPalette) =>
    toHex(readToken(FLOOR_TOKENS[key].token), FLOOR_TOKENS[key].fallback);
  return { grid: color("grid"), x: color("x"), z: color("z") };
}
