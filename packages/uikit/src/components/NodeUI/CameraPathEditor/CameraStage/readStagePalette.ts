import type { StagePalette } from "./createStageWorld";
import { cssColorToHex } from "./cssColorToHex";

/** The theme token behind each stage color, and its color without a theme. */
const STAGE_TOKENS: Readonly<
  Record<keyof StagePalette, { token: string; fallback: string }>
> = {
  primary: { token: "--color-primary", fallback: "#5b5bd6" },
  keyframe: { token: "--color-foreground", fallback: "#1c2024" },
  line: { token: "--color-muted-foreground", fallback: "#60646c" },
  grid: { token: "--color-border", fallback: "#cdced6" },
  subject: { token: "--color-muted-foreground", fallback: "#60646c" },
};

/**
 * The stage's colors, read from the theme tokens in scope at `element`, so
 * the 3D scene follows the light and dark themes like the rest of the card.
 */
export function readStagePalette(
  element: Element,
  readToken: (token: string) => string = (token) =>
    getComputedStyle(element).getPropertyValue(token).trim(),
  toHex: (value: string, fallback: string) => string = cssColorToHex
): StagePalette {
  const color = (key: keyof StagePalette) =>
    toHex(readToken(STAGE_TOKENS[key].token), STAGE_TOKENS[key].fallback);
  return {
    primary: color("primary"),
    keyframe: color("keyframe"),
    line: color("line"),
    grid: color("grid"),
    subject: color("subject"),
  };
}
